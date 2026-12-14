import { useEffect } from "react";
import { buildCanonicalUrl, SITE_NAME } from "../lib/seo";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface PageMetaProps {
  title: string;
  description: string;
  path: string;
  breadcrumbs?: BreadcrumbItem[];
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attr}="${key}"]`
  );
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

export default function PageMeta({
  title,
  description,
  path,
  breadcrumbs,
}: PageMetaProps) {
  useEffect(() => {
    const fullTitle = `${title} | ${SITE_NAME}`;
    const canonicalUrl = buildCanonicalUrl(path);

    document.title = fullTitle;
    upsertMeta("name", "description", description);
    upsertMeta("property", "og:title", fullTitle);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("name", "twitter:title", fullTitle);
    upsertMeta("name", "twitter:description", description);

    let canonical = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const jsonLdGraph: Record<string, unknown>[] = [
      {
        "@type": "WebPage",
        name: fullTitle,
        description,
        url: canonicalUrl,
      },
    ];

    if (breadcrumbs && breadcrumbs.length > 0) {
      jsonLdGraph.push({
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbs.map((crumb, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: crumb.label,
          item: buildCanonicalUrl(crumb.to || path),
        })),
      });
    }

    let script = document.head.querySelector<HTMLScriptElement>(
      'script#page-jsonld[type="application/ld+json"]'
    );
    if (!script) {
      script = document.createElement("script");
      script.id = "page-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": jsonLdGraph,
    });
  }, [title, description, path, breadcrumbs]);

  return null;
}
