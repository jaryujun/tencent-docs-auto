# Safety Reference

Tencent Docs comments are real writes. Automatic delete is limited to comments created in the current run.

## Required Confirmation Before Sending

Before running without `--dry-run`, show the user:

- document URL
- config path
- target date
- target scope
- comments JSON path
- current user
- whether scope is `all`
- `login.dataDir`
- screenshot directory if configured
- whether `--auto-delete-on-error` is enabled
- run-log path

Do not run full-scope comments from an ambiguous request. Ask for an explicit date and scope confirmation.

The project does not call an external AI API. The Agent must write `comments.json` first, then the runtime reads that file.

## Virtual List Risk Model

Tencent Docs form pages can use virtual lists. DOM nodes may be reused after scrolling.

Use the project safeguards:

- scroll and re-locate each person before action
- wait after expand and collapse
- verify the visible target before interacting
- avoid cached DOM handles
- perform post-send verification
- save screenshots for review

## Failure Handling

`login_required`:

- Report screenshot path.
- Ask the user to complete login in the persistent browser profile.
- Do not continue automatically until the user confirms login is restored.

`misalignment`:

- If `--auto-delete-on-error` is enabled, the tool may delete only the current-run comment after strict checks.
- If deletion is skipped or fails, stop wider execution.
- Report target name, screenshot path, and rollback status.

`verify_failed`:

- Report failed verification steps.
- Do not retry with a larger scope.

`no_submitters`:

- Check target date format.
- Check whether the page has loaded the expected date section.
- Check `extract.submitterStrategy`.

`no_submitters_in_scope`:

- Compare `--scope` names with extracted page names.
- Use exact names as displayed in Tencent Docs.

## Rollback

Rollback is automatic only for the current run when enabled:

- exact comment text or unique prefix must match
- author must match current user
- comment must be fresh: `刚刚`, `秒前`, or `分钟前`
- owner marker must be locatable
- delete button must be locatable

Manual rollback is still required when automatic deletion is unsafe:

1. Use execution summary and screenshot paths to identify affected comments.
2. Open Tencent Docs with the same login profile.
3. Delete or edit the incorrect comments manually.
4. Keep screenshots and logs until review is complete.
