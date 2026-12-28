# Changelog

## 0.2.1

- Update the library that keeps your sign-in in the system keychain.

## 0.2.0

- `monarch credit history` lists the credit scores Monarch holds, with the date and household member
  of each. With no score yet, it says why. The layout of a real score comes from
  other open-source Monarch tools and has not been seen live yet, so every run checks it.

## 0.1.2

- Install and update with one line, with no Git and no build. See the README.
- Error messages hide sign-in tokens and keys, as well as a password inside an address.
- `monarch auth --login --api-key -` reads the key from standard input, so it stays out of shell history.

## 0.1.1

- A service that asks for a wait of more than a minute no longer makes the command sit silent. It stops
  and says the service is limiting requests.
- The README opens with real commands.

## 0.1.0

First release. Used daily on macOS. **Not yet tested by a person on real Windows**; the
automated tests run on Windows in CI.

- `monarch login` signs in with email and password, then the code Monarch emails or your
  authenticator shows. It also takes the password on standard input and the code from a
  program (`codeCommand`), so a scheduled job can sign in again on its own.
- `monarch transactions` reads every field Monarch offers and changes transactions safely:
  an optional check that nobody changed the record first (`--expect`), a dry run, and a
  read-back before reporting success. `batch-update` applies a file of changes.
- `monarch export` writes accounts, categories and every field of every transaction in a
  date range to one JSON file.
- Accounts (balances, history, net worth, bank refresh and connection state), institutions,
  holdings, categories, tags, budgets, cash flow, recurring items, splits and attachments.
- `monarch doctor` checks the install, the settings file, the credential store, and whether
  Monarch accepts the saved token.
