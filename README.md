# AppSubmitGate GitHub Action

Run automated pre-submission checks directly on your **source repository** before you compile a build or submit to the **Apple App Store**, **Google Play (Jan 27, 2027 readiness)**, or **Chrome Web Store (MV3)**.

Powered by [AppSubmitGate](https://appsubmitgate.com).

## What It Checks

- **Apple App Store:** `Info.plist`, `PrivacyInfo.xcprivacy` Required Reason APIs (`ITMS-91053`), third-party SDK packaging evidence, and Guideline `5.1.1(v)` account-deletion checks.
- **Google Play:** January 27, 2027 five-policy readiness checks plus Data Safety vs. live Privacy Policy URL alignment.
- **Chrome Web Store (MV3):** `manifest.json` permission scopes, host-access justifications, and remotely hosted code risks.

## Quick Start (Free Pre-Check)

Add this step to `.github/workflows/appsubmitgate.yml`:

    name: AppSubmitGate Pre-Submit Check
    on: [pull_request]

    jobs:
      precheck:
        runs-on: ubuntu-latest
        steps:
          - uses: actions/checkout@v4
          - uses: hedgepoint314-byte/appsubmitgate-action@v1
            with:
              target: auto
              fail-on: high
              policy-url: https://example.com/privacy

## Optional Pro Token (Full Findings & CI Gate)

Free pre-checks run automatically with zero signup. For full remediation findings, exports, and higher CI limits, add your Pro token from [appsubmitgate.com](https://appsubmitgate.com) as a repository secret (`APPSUBMITGATE_TOKEN`):

          - uses: hedgepoint314-byte/appsubmitgate-action@v1
            with:
              target: auto
              token: ${{ secrets.APPSUBMITGATE_TOKEN }}
              comment: "true"

## Free Browser Tools

- [Apple Privacy Manifest Checker](https://appsubmitgate.com/tools/privacy-manifest-checker)
- [Google Play Jan 27, 2027 Readiness Checklist](https://appsubmitgate.com/tools/google-play-jan-27-checklist)
- [Chrome MV3 Permission Audit](https://appsubmitgate.com/tools/chrome-mv3-permission-audit)

---

*Automated Technical Pre-Check & Data-Formatting Utility — Not Legal, Engineering, or Certified Lab Advice.*
