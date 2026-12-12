package password

import (
	"strings"
	"testing"

	"golang.org/x/crypto/argon2"
)

const made = "a made-up passphrase for tests"

func TestRoundTrip(t *testing.T) {
	h, err := Hash(made)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(h, "$argon2id$v=19$m=65536,t=3,p=1$") {
		t.Fatalf("the stored text carries its settings: %q", h)
	}
	if ok, rehash := Verify(made, h); !ok || rehash {
		t.Errorf("right passphrase: ok=%v rehash=%v", ok, rehash)
	}
	if ok, _ := Verify(made+"x", h); ok {
		t.Error("a wrong passphrase verified")
	}
	if ok, _ := Verify("", h); ok {
		t.Error("an empty passphrase verified")
	}
}

func TestEachHashHasItsOwnSalt(t *testing.T) {
	a, _ := Hash(made)
	b, _ := Hash(made)
	if a == b {
		t.Error("two hashes of one passphrase were identical")
	}
}

func TestAHashMadeUnderOtherSettingsIsRehashed(t *testing.T) {
	salt := []byte("0123456789abcdef")
	key := argon2.IDKey([]byte(made), salt, 1, 8*1024, 1, KeyLen)
	old := encode(8*1024, 1, 1, salt, key)
	ok, rehash := Verify(made, old)
	if !ok || !rehash {
		t.Errorf("old settings: ok=%v rehash=%v, want true true", ok, rehash)
	}
	if ok, rehash := Verify("wrong", old); ok || rehash {
		t.Errorf("a wrong passphrase on an old hash: ok=%v rehash=%v", ok, rehash)
	}
}

func TestOnlyTheHashesThisProgramMakesVerify(t *testing.T) {
	good, _ := Hash(made)
	parts := strings.Split(good, "$")
	cases := map[string]string{
		"empty":            "",
		"a word":           "password",
		"other algorithm":  strings.Replace(good, "argon2id", "argon2i", 1),
		"other version":    strings.Replace(good, "v=19", "v=16", 1),
		"too much memory":  "$argon2id$v=19$m=4194304,t=3,p=1$" + parts[4] + "$" + parts[5],
		"too many passes":  "$argon2id$v=19$m=65536,t=99,p=1$" + parts[4] + "$" + parts[5],
		"too many lanes":   "$argon2id$v=19$m=65536,t=3,p=64$" + parts[4] + "$" + parts[5],
		"zero passes":      "$argon2id$v=19$m=65536,t=0,p=1$" + parts[4] + "$" + parts[5],
		"settings swapped": "$argon2id$v=19$t=3,m=65536,p=1$" + parts[4] + "$" + parts[5],
		"a short salt":     "$argon2id$v=19$m=65536,t=3,p=1$AAAA$" + parts[5],
		"padded base64":    good + "=",
		"a missing part":   "$argon2id$v=19$m=65536,t=3,p=1$" + parts[4],
		"an extra part":    good + "$x",
	}
	for name, h := range cases {
		if ok, _ := Verify(made, h); ok {
			t.Errorf("%s: verified", name)
		}
	}
}

func TestTheDummyNeverVerifiesAnything(t *testing.T) {
	if ok, _ := Verify(made, dummy()); ok {
		t.Error("the dummy hash verified a passphrase")
	}
	VerifyDummy(made) // takes a check's time, returns nothing
}

func FuzzParse(f *testing.F) {
	good, _ := Hash(made)
	f.Add(good)
	f.Add("$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
	f.Add("")
	f.Fuzz(func(t *testing.T, s string) {
		p, err := parse(s)
		if err != nil {
			return
		}
		// Whatever parses must be within what a function can afford.
		if p.memory > maxMemory || p.passes > maxPasses || p.lanes > maxLanes {
			t.Fatalf("settings out of bounds: %+v", p)
		}
		if encode(p.memory, p.passes, p.lanes, p.salt, p.key) != s {
			t.Fatalf("a hash that parses must be exactly what encode writes: %q", s)
		}
	})
}
