export function SetupMessage() {
  return (
    <section className="card">
      <p className="lg-mark inline-block">LG</p>
      <h1 className="mt-4 text-2xl font-semibold">Daily Stock needs a database connection</h1>
      <p className="mt-3 text-muted">
        Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for the app. Account changes
        also need SUPABASE_SERVICE_ROLE_KEY on the server. Create the first admin with the
        create-admin script, which reads the username and password from the environment when it runs.
      </p>
    </section>
  );
}
