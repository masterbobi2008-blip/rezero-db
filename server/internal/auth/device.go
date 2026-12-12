package auth

import "strings"

// Device names a browser for the list of signed-in devices ("Windows ·
// Chrome") from its User-Agent text. Only fixed words come out: whatever
// else the text says is never stored or logged, so a device label can't carry
// anything someone typed (D8: logs record codes, never text).
func Device(userAgent string) string {
	return osName(userAgent) + " · " + browserName(userAgent)
}

// osName: the order matters (an Android phone's text also says Linux, an
// iPhone's also says Mac OS X).
func osName(ua string) string {
	switch {
	case strings.Contains(ua, "Android"):
		return "Android"
	case strings.Contains(ua, "iPhone"), strings.Contains(ua, "iPad"), strings.Contains(ua, "iPod"):
		return "iOS"
	case strings.Contains(ua, "Windows"):
		return "Windows"
	case strings.Contains(ua, "CrOS"):
		return "ChromeOS"
	case strings.Contains(ua, "Macintosh"), strings.Contains(ua, "Mac OS X"):
		return "macOS"
	case strings.Contains(ua, "Linux"), strings.Contains(ua, "X11"):
		return "Linux"
	}
	return "Unknown system"
}

// browserName: Chrome's text appears inside most other Chromium browsers'
// and Safari's inside nearly all, so the specific ones come first.
func browserName(ua string) string {
	switch {
	case strings.Contains(ua, "SamsungBrowser/"):
		return "Samsung Internet"
	case strings.Contains(ua, "Edg/"), strings.Contains(ua, "EdgA/"), strings.Contains(ua, "EdgiOS/"):
		return "Edge"
	case strings.Contains(ua, "OPR/"), strings.Contains(ua, "OPT/"):
		return "Opera"
	case strings.Contains(ua, "Firefox/"), strings.Contains(ua, "FxiOS/"):
		return "Firefox"
	case strings.Contains(ua, "Chrome/"), strings.Contains(ua, "CriOS/"):
		return "Chrome"
	case strings.Contains(ua, "Safari/"):
		return "Safari"
	}
	return "Unknown browser"
}
