# Sample data

Ready-made data for trying Gujarat. The set is for a fictional online store, "Rangoli Store": **50 test cases, 93 steps, 7 folders and 8 requirements.**

## Order matters

The importer matches folders and requirements **by name**, so create those first.

| Step | File | Where to put it |
|---|---|---|
| 1 | `1-folders-modules.csv` | **Test Repository → New folder** (one per row), or *Settings → Modules* |
| 2 | `2-requirements.csv` | *Settings → Requirements*. Pick the folder in the `module` column |
| 3 | `3-environments.csv` | *Settings → Environments* |
| 4 | `4-holidays.csv` | *Settings → Holidays* (optional) |
| 5 | `5-team-roles.csv` | A guide to which role each person needs under *Settings → Members* (optional) |
| 6 | `test-cases-all.csv` | **Bulk Upload** |

## Test case files

All of these hold the same test cases. Use whichever format you want to try.

| File | Use |
|---|---|
| `test-cases-all.csv` | One file, CSV |
| `test-cases-all.xlsx` | One file, Excel |
| `test-cases-all.json` | One file, JSON with nested steps |
| `test-cases-part-1/2/3-*.csv` | Select all three at once to try multi-file upload. Do not upload these together with `test-cases-all` |
| `test-cases-with-errors.csv` | Deliberate mistakes (bad priority, unknown folder, missing steps, duplicate). Shows how rejections look. Expect 1 valid and 6 invalid |

Format: one row per step. A row with a title starts a test case; the rows below it with a blank title add steps.

Uploading the same test cases twice: choose *Skip existing* to leave them alone, or *Update existing* to save a new version.

## Tips

- Use a separate demo project, not a real one.
- Tags and status cannot be imported yet; folders and requirements must already exist.
