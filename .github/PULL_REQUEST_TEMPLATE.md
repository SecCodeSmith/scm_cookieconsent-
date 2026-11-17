## Summary

<!-- What changes for the shop owner or the visitor, and why. -->

## Related OpenSpec change

<!-- openspec/changes/<change-name>, or "none" -->

## Checklist

- [ ] `node tests/unit/gcm_bootstrap.harness.js` and `node tests/unit/check-bootstrap-min.js` pass (the minified bootstrap in `gcm_bootstrap.tpl` matches its source)
- [ ] PHP stays valid on PHP 7.1 (no newer syntax in the shipped files)
- [ ] New or changed source files carry the "SecCodeSmith Commercial License v1.1" header
- [ ] The Playwright suite in `tests/e2e` was run, or the change cannot affect the storefront
- [ ] README and the OpenSpec change are updated
- [ ] No secrets, shop names, domains, customer data or private e-mail addresses in the diff, tests, fixtures or docs (this repository is public)
- [ ] `graphify update .` was run after the code change

## Test evidence

<!-- Paste the relevant output, or describe how it was checked. -->
