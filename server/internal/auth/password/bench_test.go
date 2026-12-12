package password

import "testing"

// BenchmarkVerify times one check under today's settings (phase 12, pick 1a):
// the plan wants about 0.2 to 0.4 s on a function's one CPU.
func BenchmarkVerify(b *testing.B) {
	h, _ := Hash("a made-up passphrase for tests")
	b.ResetTimer()
	for b.Loop() {
		Verify("a made-up passphrase for tests", h)
	}
}
