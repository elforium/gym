# Elforium Gym development principles

## Project

- Build a responsive family home-gym website using plain HTML, CSS, and JavaScript.
- Keep `workout-plan.md` as the single source of truth for workout content. Do not duplicate exercise plans in HTML or JavaScript.
- Preserve existing workout content unless the user explicitly requests a plan change.

## Language and naming

- Use English for filenames, code comments, and variable/function names.
- Use Swedish for exercise names, instructions, and user interface text.
- Use kebab-case for filenames and directories, camelCase for JavaScript variables and functions, PascalCase for classes, and UPPER_SNAKE_CASE for constants.

## Implementation

- Prefer simple, dependency-free code and broad compatibility with older browsers.
- Use stable, permanent IDs for users, workout programs, and exercises. Exercise history must follow the exercise ID if it moves between workouts.
- Keep user profiles, program assignments, weights, and history individual. Profiles and program assignments are stored locally in localStorage; multiple profiles may reference the same program. A profile selector is not secure authentication.
- Do not put personal information or private workout data in this public repository.
- Maintain the dark Dusty Green palette: background `#202522`, cards `#303832`, accent `#8d9785`, headings `#a4b49a`, secondary text `#c5d5c1`, body text `#f0f0f0`.
- Keep the interface readable on desktop, mobile, tablet, and TV.
- Keep exercise image paths, crop positions, and exercise instructions in workout-plan.md; store self-hosted exercise illustrations in images/.
- TV mode should support large readable exercise cards and keyboard navigation. Fullscreen must gracefully fall back when the browser does not support its API.
- Update README.md and the development plan when functionality changes.

## Git and verification

- Work in the existing repository and preserve unrelated user changes.
- Do not commit or push unless the user explicitly approves it.
- When a user requests local verification, serve the site over HTTP so `workout-plan.md` can be loaded; opening the HTML through `file://` does not support the fetch mechanism.
