import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <section className="card">
        <h1 className="section-title">That page is not here</h1>
        <p className="mt-2 text-muted">The stock check lives on STOCK CHECK.</p>
        <Link className="btn btn-primary mt-4" href="/">
          Go to STOCK CHECK
        </Link>
      </section>
    </main>
  );
}
