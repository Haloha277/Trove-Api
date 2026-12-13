# Implementation notes

The sync workflow is exercised in CI before the catalog is committed. The production catalog is generated from the public source adapters and filtered by the six-calendar-month freshness rule.

Catalog persistence in CI uses paths relative to the Tools MI working directory.

The scheduled sync also rebases before pushing to avoid overwriting concurrent changes.

GitHub XML candidates are accepted only when their file path indicates an editing preset/template/project, preventing unrelated XML noise.
