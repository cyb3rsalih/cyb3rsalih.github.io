# Agent instructions

- Keep the public Astro site fully static. The admin is a separate loopback application. Never include admin files or local drafts in the Pages artifact.
- Store public articles as `content/posts/<slug>.md` and their referenced media as `assets/posts/<slug>/<filename>`. Keep published slugs stable. Parse frontmatter through the shared validation schema.
- Keep unpublished Markdown and image files under `.local-drafts/`. Keep the directory ignored. Adding a draft flag does not protect a file tracked by Git.
- Preserve base-relative links through the site link helper and Markdown asset pipeline. Verify both root and repository-subpath builds after route or asset changes.
- Keep Git operations explicit and scoped to reviewed paths. Use the native CLI with argument arrays. Never force-push, hard-reset, stage the entire checkout, resolve a conflict automatically, or overwrite unrelated changes. Only push to a real remote with the user's explicit authorization.
- Keep Fastify on `127.0.0.1`. Preserve Host, Origin, CSRF, preview sanitation and file validation. Exercise publishing only against temporary local remotes in tests.
- Run `npm run check`, `npm test` and `npm run build` with a supported Node release before handing off an implementation.
- Keep the menu and public archive useful without JavaScript. Reuse the shared theme and article styles. For UI changes, inspect desktop and mobile views.
