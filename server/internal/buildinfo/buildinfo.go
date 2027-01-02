// Package buildinfo says which version of the app is running and where.
package buildinfo

import "os"

// Version is the app's version: the last finished phase (D12); 1.0 is the switch
// from gen 1 (phase 78).
const Version = "1.0"

// Info is what the health check reports.
type Info struct {
	Version string `json:"version"`
	Commit  string `json:"commit"`
	Region  string `json:"region"`
}

// Current reads the commit and region Vercel gives every function. Both are
// "local" when running on the laptop.
func Current() Info {
	commit := os.Getenv("VERCEL_GIT_COMMIT_SHA")
	if len(commit) > 7 {
		commit = commit[:7]
	}
	if commit == "" {
		commit = "local"
	}
	region := os.Getenv("VERCEL_REGION")
	if region == "" {
		region = "local"
	}
	return Info{Version: Version, Commit: commit, Region: region}
}
