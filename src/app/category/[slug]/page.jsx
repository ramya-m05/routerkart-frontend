import Link from "next/link";
import { notFound } from "next/navigation";
import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import { whatsappLink } from "../../homeContent";
import {
  CATEGORY_PAGES,
  SITE_NAME,
  absoluteUrl,
  categoryPath,
  discountPercent,
  fetchAllProducts,
  formatInr,
  getCategoryPage,
  jsonLdString,
  packQuantity,
  productPath,
  stripText,
  unitPrice,
} from "../../../utils/seo";

export const revalidate = 300;

export function generateStaticParams() {
  return CATEGORY_PAGES.map((c) => ({ slug: c.slug }));
}

function inStockFirst(products) {
  return [...products].sort((a, b) => (b.stock > 0) - (a.stock > 0) || new Date(b.createdAt) - new Date(a.createdAt));
}

async function load(slug) {
  const page = getCategoryPage(slug);
  if (!page) return null;
  const all = await fetchAllProducts();
  return { page, all, products: inStockFirst(all.filter(page.match)) };
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) return { title: "Category not found", robots: { index: false } };
  const { page, products } = data;
  const path = categoryPath(page.slug);
  return {
    title: { absolute: `${page.title} | ${SITE_NAME}` },
    description: page.description,
    alternates: { canonical: path },
    // Thin pages hurt the whole site: keep empty categories out of the index until stocked.
    robots: products.length ? undefined : { index: false, follow: true },
    openGraph: {
      title: page.title,
      description: page.description,
      url: absoluteUrl(path),
      siteName: SITE_NAME,
      locale: "en_IN",
      type: "website",
      images: products[0]?.images?.[0] ? [{ url: products[0].images[0], alt: page.name }] : undefined,
    },
  };
}

export default async function CategoryPage({ params }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { page, all, products } = data;
  const url = absoluteUrl(categoryPath(page.slug));
  const inStock = products.filter((p) => p.stock > 0);
  const prices = inStock.map((p) => Number(p.price)).filter((n) => n > 0);
  const others = CATEGORY_PAGES.filter((c) => c.slug !== page.slug && all.some(c.match));

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: page.name,
      description: page.description,
      url,
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: products.length,
        itemListElement: products.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absoluteUrl(productPath(p)),
          name: stripText(p.name),
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
        { "@type": "ListItem", position: 2, name: "Store", item: absoluteUrl("/store") },
        { "@type": "ListItem", position: 3, name: page.name, item: url },
      ],
    },
    ...(page.faqs.length
      ? [{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: page.faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }]
      : []),
  ];

  return (
    <>
      {jsonLd.map((item, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(item) }} />
      ))}
      <Navbar products={all} />
      <main className="rk-catpage">
        <style>{css}</style>

        <nav aria-label="Breadcrumb" className="rk-crumbs">
          <Link href="/">Home</Link> <span aria-hidden="true">/</span> <Link href="/store">Store</Link>{" "}
          <span aria-hidden="true">/</span> <span aria-current="page">{page.name}</span>
        </nav>

        <header className="rk-cathead">
          <h1>{page.h1 || page.name}</h1>
          <p>{page.intro}</p>
          {prices.length > 0 && (
            <p className="rk-catmeta">
              {inStock.length} {inStock.length === 1 ? "product" : "products"} in stock · from {formatInr(Math.min(...prices))} · COD on eligible orders · delivery
              across India
            </p>
          )}
        </header>

        {products.length ? (
          <ul className="rk-grid">
            {products.map((p) => {
              const off = discountPercent(p);
              const img = p.images?.[0] || p.image || "/placeholder.png";
              return (
                <li key={p._id}>
                  <Link href={productPath(p)} className="rk-card">
                    <span className="rk-card-img">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt={stripText(p.name)} loading="lazy" width="240" height="240" />
                      {off > 0 && <span className="rk-off">{off}% off</span>}
                    </span>
                    <span className="rk-card-body">
                      <span className="rk-card-name">{stripText(p.name)}</span>
                      <span className="rk-card-price">
                        {formatInr(p.price)}
                        {Number(p.originalPrice) > Number(p.price) && <s>{formatInr(p.originalPrice)}</s>}
                      </span>
                      <span className={p.stock > 0 ? "rk-stock" : "rk-stock rk-out"}>
                        {p.stock > 0 ? "In stock" : "Out of stock"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rk-empty">
            <p>No {page.short.toLowerCase()} are listed right now.</p>
            <a href={whatsappLink(`Hi RouterKart, I'm looking for ${page.short}.`)} target="_blank" rel="noopener noreferrer">
              Ask on WhatsApp
            </a>
          </div>
        )}

        {page.priceTable && inStock.length > 0 && (
          <section className="rk-section">
            <h2>{page.short} price list in India</h2>
            <div className="rk-tablewrap">
              <table className="rk-prices">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Price</th>
                    <th scope="col">Per unit</th>
                  </tr>
                </thead>
                <tbody>
                  {[...inStock]
                    .sort((a, b) => (unitPrice(a) ?? Number(a.price)) - (unitPrice(b) ?? Number(b.price)))
                    .map((p) => (
                      <tr key={p._id}>
                        <td>
                          <Link href={productPath(p)}>{stripText(p.name)}</Link>
                        </td>
                        <td>
                          {formatInr(p.price)}
                          {packQuantity(p) > 1 && <span className="rk-pack"> for {packQuantity(p)}</span>}
                        </td>
                        <td>{formatInr(unitPrice(p) ?? p.price)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="rk-note">In-stock prices, updated automatically from the store.</p>
          </section>
        )}

        {page.guide.length > 0 && (
          <section className="rk-section">
            <h2>Which {page.short} is right for you?</h2>
            <dl className="rk-guide">
              {page.guide.map(([term, text]) => (
                <div key={term}>
                  <dt>{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {page.faqs.length > 0 && (
          <section className="rk-section">
            <h2>{page.short}: common questions</h2>
            {page.faqs.map((f) => (
              <details key={f.q} className="rk-faq">
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </section>
        )}

        {others.length > 0 && (
          <section className="rk-section">
            <h2>More categories</h2>
            <ul className="rk-links">
              {others.map((c) => (
                <li key={c.slug}>
                  <Link href={categoryPath(c.slug)}>{c.name}</Link>
                </li>
              ))}
              <li>
                <Link href="/store">All products</Link>
              </li>
            </ul>
          </section>
        )}
      </main>
      <Footer />
    </>
  );
}

const css = `
.rk-catpage { max-width: 1200px; margin: 0 auto; padding: 20px 20px 48px; color: #111; }
.rk-crumbs { font-size: 12px; color: #888; margin-bottom: 14px; }
.rk-crumbs a { color: #666; text-decoration: none; }
.rk-crumbs a:hover { text-decoration: underline; }
.rk-cathead h1 { font-size: clamp(26px, 3.4vw, 38px); font-weight: 900; letter-spacing: -0.8px; margin: 0 0 8px; }
.rk-cathead p { color: #555; font-size: 15px; line-height: 1.65; max-width: 760px; margin: 0 0 6px; }
.rk-cathead .rk-catmeta { color: #16a34a; font-weight: 700; font-size: 13px; }
.rk-grid { list-style: none; padding: 0; margin: 24px 0 8px; display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
.rk-card { display: flex; flex-direction: column; height: 100%; background: #fff; border: 1px solid #eee; border-radius: 16px; overflow: hidden; text-decoration: none; color: inherit; transition: transform .2s ease, box-shadow .2s ease; }
.rk-card:hover { transform: translateY(-3px); box-shadow: 0 14px 30px -14px rgba(0,0,0,.25); }
.rk-card-img { position: relative; display: block; aspect-ratio: 1; overflow: hidden; background: #f7f7f7; }
.rk-card-img img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; padding: 10px; box-sizing: border-box; }
.rk-off { position: absolute; z-index: 1; top: 10px; left: 10px; background: #ef4444; color: #fff; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 6px; }
.rk-card-body { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px 14px; }
.rk-card-name { font-weight: 700; font-size: 14px; line-height: 1.4; }
.rk-card-price { font-weight: 900; font-size: 17px; }
.rk-card-price s { color: #aaa; font-weight: 500; font-size: 13px; margin-left: 6px; }
.rk-stock { font-size: 12px; font-weight: 700; color: #16a34a; }
.rk-stock.rk-out { color: #b91c1c; }
.rk-empty { margin: 24px 0; padding: 28px; border: 1px dashed #ddd; border-radius: 16px; text-align: center; color: #555; }
.rk-empty a { display: inline-block; margin-top: 8px; background: #111; color: #fff; padding: 10px 18px; border-radius: 10px; font-weight: 700; text-decoration: none; }
.rk-section { margin-top: 36px; }
.rk-section h2 { font-size: 20px; font-weight: 900; letter-spacing: -0.3px; margin: 0 0 12px; }
.rk-guide { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); margin: 0; }
.rk-guide div { background: #fafafa; border: 1px solid #eee; border-radius: 14px; padding: 14px 16px; }
.rk-guide dt { font-weight: 800; margin-bottom: 4px; }
.rk-guide dd { margin: 0; color: #555; font-size: 14px; line-height: 1.6; }
.rk-tablewrap { overflow-x: auto; border: 1px solid #eee; border-radius: 14px; }
.rk-prices { width: 100%; border-collapse: collapse; font-size: 14px; }
.rk-prices th, .rk-prices td { text-align: left; padding: 10px 14px; border-bottom: 1px solid #f0f0f0; }
.rk-prices th { background: #fafafa; font-weight: 800; font-size: 12px; text-transform: uppercase; letter-spacing: .4px; color: #555; }
.rk-prices tr:last-child td { border-bottom: 0; }
.rk-prices td:nth-child(n+2) { white-space: nowrap; font-weight: 700; }
.rk-prices a { color: #111; text-decoration: none; }
.rk-prices a:hover { text-decoration: underline; }
.rk-pack { color: #888; font-weight: 500; }
.rk-note { color: #888; font-size: 12px; margin: 8px 0 0; }
.rk-faq { border-bottom: 1px solid #eee; padding: 12px 0; }
.rk-faq summary { cursor: pointer; font-weight: 700; }
.rk-faq p { color: #555; line-height: 1.65; margin: 8px 0 0; }
@media (max-width: 640px) {
  .rk-grid { grid-template-columns: 1fr 1fr; gap: 10px; }
  .rk-card-body { padding: 10px; }
  .rk-card-name { font-size: 13px; }
  .rk-card-price { font-size: 15px; }
}
.rk-links { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 10px; }
.rk-links a { display: inline-block; padding: 8px 14px; border: 1px solid #e5e5e5; border-radius: 999px; color: #111; text-decoration: none; font-weight: 700; font-size: 13px; }
.rk-links a:hover { border-color: #111; }
`;
