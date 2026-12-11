## ADDED Requirements

### Requirement: The privacy-policy URL is an http(s) address or a site path
The admin form SHALL accept an empty value, an absolute `http` or `https` URL with a host and no user-info, or a path that starts with a single `/`; any other scheme, a leading `//` or `/\`, whitespace, control characters and backslashes SHALL be refused. A stored value that fails the same rule SHALL render no link.

#### Scenario: Script scheme
- **WHEN** the admin saves `javascript:alert(1)`
- **THEN** an error is shown and the value is not saved

#### Scenario: Protocol-relative path
- **WHEN** the admin saves `//evil.example/p`
- **THEN** an error is shown

#### Scenario: Valid values
- **WHEN** the admin saves `https://shop.test/privacy` or `/content/2-privacy`
- **THEN** the value is saved

### Requirement: Script data is encoded in PHP
Values the banner template prints inside a script block SHALL be produced by the module's script-safe JSON encoder, not by Smarty `json_encode`.

#### Scenario: Position with a quote
- **WHEN** a text value contains `</script>`
- **THEN** the page contains no closing script tag from it

### Requirement: The consent export never truncates silently
The CSV export SHALL contain every row of the requested range or SHALL refuse with a message that names the first date not covered.

#### Scenario: Range above the memory guard
- **GIVEN** a range holding more rows than the guard
- **WHEN** the admin exports it
- **THEN** no file is produced and the message asks for a shorter range starting at the named date

### Requirement: Uninstall and saving fail loudly and completely
Uninstall SHALL attempt every table drop and configuration removal even when one fails and SHALL return failure afterwards. Saving the conversion settings SHALL validate every field before writing any.

#### Scenario: One drop fails
- **GIVEN** dropping the first table fails
- **WHEN** the module is uninstalled
- **THEN** the other tables and keys are still removed and the uninstall reports failure

#### Scenario: Second field invalid
- **WHEN** the conversion form is saved with a valid first field and an invalid second field
- **THEN** no field is written

### Requirement: Every guard has a test that fails without it
Each decision named in the audit mutants M13-M22 (admin and records token, POST-only, purchase state gate and emission start, consent-record rate refusal and category whitelist, payment-status token, check cap and paid check) SHALL have a test that fails when the guard is removed.

#### Scenario: Guard removed
- **GIVEN** a scratch copy with one guard deleted
- **WHEN** the suites run
- **THEN** at least one test fails

### Requirement: The minified scripts equal their sources
The build SHALL fail when `gcm_bootstrap.tpl` or `scm_cookieconsent.min.js` differs from a pinned-terser minification of its source.

#### Scenario: Stale minified banner
- **GIVEN** `scm_cookieconsent.js` was edited without rebuilding
- **WHEN** the check runs
- **THEN** it exits non-zero
