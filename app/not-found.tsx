import Link from "next/link";

export default function NotFound() {
  return (
    <div className="app auth-app">
      <div className="page">
        <p className="kicker">404</p>
        <h1>Esa página no está.</h1>
        <p className="lede">Igual se fue de after.</p>
        <Link className="btn btn-acid" href="/">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
