
I want you to establish permanent development standards for the Stylehyip ecommerce repository to prevent regressions, broken pages, incomplete implementations and unnecessary code changes.

### Objective

Create or update `.github/copilot-instructions.md` with comprehensive repository-wide development instructions.

These instructions must apply to all future Copilot coding tasks in this repository.

### 1. Understand the existing application

Before modifying anything:

- Inspect the existing project structure.
- Understand the Next.js App Router architecture.
- Understand Supabase authentication, database schema and RLS policies.
- Understand existing API routes and shared components.
- Identify dependencies between frontend pages, backend services and database operations.
- Reuse existing implementations wherever possible.

Never assume that a feature is missing without investigating the existing codebase.

### 2. Prevent regressions

- Never modify unrelated files.
- Avoid unnecessary refactoring.
- Do not replace working implementations without justification.
- Preserve existing functionality and API contracts.
- Check the impact of changes on dependent pages and components.
- Do not remove existing features to fix another feature.
- Maintain responsive layouts and existing design consistency.
- Never modify database schemas or RLS policies without understanding their impact.

### 3. Mandatory testing

After every implementation:

- Run TypeScript checks.
- Run ESLint.
- Run relevant unit and integration tests.
- Run the production build.
- Test affected API endpoints.
- Test affected frontend pages.
- Check browser console errors.
- Check server-side errors.
- Verify authentication and authorization.
- Perform regression testing on related functionality.

Never report tests as successful unless they were actually executed.

### 4. Protect critical functionality

Pay particular attention to:

- Authentication and account management.
- Customer dashboards.
- Admin dashboards.
- Product management.
- Shopping cart.
- Checkout.
- M-Pesa integration.
- WhatsApp inquiries.
- Order management.
- Notification system.
- Customer management.
- Admin settings.
- SEO and metadata.
- Supabase database operations and security.

Changes to one module must not break another.

### 5. Git and deployment practices

- Never push directly to `main`.
- Create a dedicated feature or bug-fix branch.
- Keep changes focused on the assigned task.
- Review the Git diff before committing.
- Submit changes through pull requests.
- Ensure automated checks pass before merging.
- Never expose environment variables, service-role keys or credentials.
- Never use production customer data for testing.

### 6. Error handling

- Investigate root causes rather than applying temporary workarounds.
- Avoid suppressing TypeScript errors.
- Do not disable existing tests to make builds pass.
- Provide meaningful error messages.
- Add appropriate logging without exposing sensitive information.

### 7. Completion report

Every completed task must include:

1. What was implemented.
2. Files created or modified.
3. Root cause of the issue, where applicable.
4. Tests executed.
5. Tests passed and failed.
6. Production build status.
7. Potential regressions identified.
8. Any outstanding issues.

### 8. Initial repository assessment

Before finalizing these instructions:

- Inspect the repository.
- Identify the existing testing infrastructure.
- Identify missing testing tools.
- Recommend an appropriate Playwright setup.
- Recommend GitHub Actions workflows for automated validation.
- Identify critical customer and admin journeys that need regression tests.

Do not introduce unnecessary dependencies or rewrite the application during this assessment.

First create the permanent instruction file, then provide a report of what was established and what remains to be implemented.

IMPORTANT: These standards must prioritize application stability, backward compatibility, security and maintainability over speed of implementation.
