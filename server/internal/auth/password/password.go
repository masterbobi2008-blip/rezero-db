// Package password keeps the admin's passphrase only as an argon2id hash
// (D8 A3, phase 12) and checks a typed passphrase against it.
//
// The hash is one standard text, "$argon2id$v=19$m=65536,t=3,p=1$salt$key",
// which carries its own settings: a hash made under older settings still
// verifies, and Verify says it should be made again under today's, so the
// next sign-in upgrades it by itself.
//
// Today's settings are RFC 9106's second recommendation with the lanes cut to
// the one CPU a Vercel function has: 64 MiB of memory, 3 passes, 1 lane. A
// check takes a fraction of a second and 64 MiB of the function's 2 GB; the
// sign-in route lets at most two run at once (auth.Exclusive).
package password

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"

	"golang.org/x/crypto/argon2"
)

// Today's settings.
const (
	Memory  = 64 * 1024 // in KiB: 64 MiB
	Passes  = 3
	Lanes   = 1
	SaltLen = 16
	KeyLen  = 32
)

// MinLength is the shortest passphrase the account command accepts (a long
// passphrase of about four or five words, D8 A3).
const MinLength = 20

// MaxLength is the longest the sign-in route accepts, in characters, so no
// one can make the server hash a huge text.
const MaxLength = 1024

// The most a stored hash's settings may ask for: a damaged or planted row
// must not make the function allocate gigabytes.
const (
	maxMemory = 256 * 1024
	maxPasses = 10
	maxLanes  = 4
)

var b64 = base64.RawStdEncoding

// Hash makes the stored text for a passphrase, with a new random salt.
func Hash(passphrase string) (string, error) {
	salt := make([]byte, SaltLen)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("make a salt: %w", err)
	}
	key := argon2.IDKey([]byte(passphrase), salt, Passes, Memory, Lanes, KeyLen)
	return encode(Memory, Passes, Lanes, salt, key), nil
}

func encode(memory, passes uint32, lanes uint8, salt, key []byte) string {
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, memory, passes, lanes, b64.EncodeToString(salt), b64.EncodeToString(key))
}

// decode reads one base64 part, only in the exact form encode writes: Go's
// decoder skips line breaks, which a stored hash must never hold.
func decode(text string) ([]byte, bool) {
	raw, err := b64.Strict().DecodeString(text)
	if err != nil || b64.EncodeToString(raw) != text {
		return nil, false
	}
	return raw, true
}

type parsed struct {
	memory, passes uint32
	lanes          uint8
	salt, key      []byte
}

var errBadHash = errors.New("password: not an argon2id hash this program made")

// parse reads a stored hash. It refuses anything that isn't the exact shape
// Hash writes, and settings beyond what a function can afford.
func parse(encoded string) (parsed, error) {
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[0] != "" || parts[1] != "argon2id" || parts[2] != "v="+strconv.Itoa(argon2.Version) {
		return parsed{}, errBadHash
	}
	var p parsed
	var m, t, l uint64
	settings := strings.Split(parts[3], ",")
	if len(settings) != 3 {
		return parsed{}, errBadHash
	}
	for i, want := range []string{"m=", "t=", "p="} {
		n, ok := strings.CutPrefix(settings[i], want)
		if !ok {
			return parsed{}, errBadHash
		}
		v, err := strconv.ParseUint(n, 10, 32)
		if err != nil || strconv.FormatUint(v, 10) != n { // no "01", no "+1"
			return parsed{}, errBadHash
		}
		switch i {
		case 0:
			m = v
		case 1:
			t = v
		case 2:
			l = v
		}
	}
	if m < 8 || m > maxMemory || t < 1 || t > maxPasses || l < 1 || l > maxLanes {
		return parsed{}, errBadHash
	}
	var ok bool
	if p.salt, ok = decode(parts[4]); !ok || len(p.salt) < 8 || len(p.salt) > 64 {
		return parsed{}, errBadHash
	}
	if p.key, ok = decode(parts[5]); !ok || len(p.key) < 16 || len(p.key) > 64 {
		return parsed{}, errBadHash
	}
	p.memory, p.passes, p.lanes = uint32(m), uint32(t), uint8(l)
	return p, nil
}

// Verify checks a typed passphrase against a stored hash. rehash is true
// when the passphrase is right but the stored hash was made under settings
// other than today's. A stored text that isn't a hash this program made
// never verifies.
func Verify(passphrase, encoded string) (ok, rehash bool) {
	p, err := parse(encoded)
	if err != nil {
		return false, false
	}
	got := argon2.IDKey([]byte(passphrase), p.salt, p.passes, p.memory, p.lanes, uint32(len(p.key)))
	if subtle.ConstantTimeCompare(got, p.key) != 1 {
		return false, false
	}
	return true, p.memory != Memory || p.passes != Passes || p.lanes != Lanes || len(p.key) != KeyLen
}

// dummy is a hash of a passphrase no one knows, made under today's settings.
// A try for a name that isn't the account's is checked against it, so a wrong
// name takes as long as a wrong passphrase.
var dummy = sync.OnceValue(func() string {
	secret := make([]byte, 32)
	_, _ = rand.Read(secret)
	h, err := Hash(base64.RawStdEncoding.EncodeToString(secret))
	if err != nil {
		panic(err) // the system has no randomness: nothing safe can go on
	}
	return h
})

// VerifyDummy spends the time of one check on nothing.
func VerifyDummy(passphrase string) {
	Verify(passphrase, dummy())
}
