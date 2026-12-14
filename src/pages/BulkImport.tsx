import { useCallback, useEffect, useState } from "react";
import Breadcrumbs from "../components/Breadcrumbs";
import PageMeta from "../components/PageMeta";
import {
  groupRowsByCreator,
  parseCreatorCsv,
  SAMPLE_CREATOR_CSV,
  type GroupedCreatorImport,
  type ParsedCsvRow,
} from "../lib/csvImport";
import { supabase } from "../lib/supabase";
import { createSlug, formatFollowers } from "../lib/utils";
import type { ProductType, Retailer } from "../types";

type ExistingCreator = {
  id: string;
  name: string;
  slug: string;
};

type ExistingProduct = {
  id: string;
  name: string;
  product_type_id: string | null;
};

type ImportSummary = {
  creatorsCreated: number;
  creatorsSkipped: number;
  productsCreated: number;
  productsReused: number;
  linksCreated: number;
  linksSkipped: number;
  errors: string[];
};

export default function BulkImport() {
  const [csvText, setCsvText] = useState("");
  const [parsedRows, setParsedRows] = useState<ParsedCsvRow[]>([]);
  const [headerError, setHeaderError] = useState<string | null>(null);

  const [existingCreators, setExistingCreators] = useState<ExistingCreator[]>([]);
  const [existingProducts, setExistingProducts] = useState<ExistingProduct[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [retailers, setRetailers] = useState<Retailer[]>([]);

  const [loadingReference, setLoadingReference] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const loadReferenceData = useCallback(async () => {
    setError("");
    const [creatorsRes, productsRes, typesRes, retailersRes] = await Promise.all([
      supabase.from("creators").select("id, name, slug"),
      supabase.from("products").select("id, name, product_type_id"),
      supabase
        .from("product_types")
        .select("id, name, slug")
        .eq("status", "active")
        .order("name"),
      supabase
        .from("retailers")
        .select("id, name")
        .eq("status", "active")
        .order("name"),
    ]);

    if (creatorsRes.error) {
      setError(creatorsRes.error.message);
    } else {
      setExistingCreators(creatorsRes.data || []);
    }

    if (!productsRes.error) {
      setExistingProducts(productsRes.data || []);
    }
    if (!typesRes.error) {
      setProductTypes(typesRes.data || []);
    }
    if (!retailersRes.error) {
      setRetailers(retailersRes.data || []);
    }

    setLoadingReference(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadReferenceData());
  }, [loadReferenceData]);

  function handleCsvChange(nextText: string) {
    setCsvText(nextText);
    setSummary(null);
    setError("");

    if (!nextText.trim()) {
      setParsedRows([]);
      setHeaderError(null);
      return;
    }

    const result = parseCreatorCsv(nextText);
    setParsedRows(result.rows);
    setHeaderError(result.headerError);
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleCsvChange(text);
    event.target.value = "";
  }

  function downloadTemplate() {
    const blob = new Blob([SAMPLE_CREATOR_CSV], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "creatorgear_bulk_import_template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const existingCreatorNames = new Set(
    existingCreators.map((c) => c.name.trim().replace(/\s+/g, " ").toLocaleLowerCase())
  );
  const existingCreatorSlugs = new Set(existingCreators.map((c) => c.slug));

  function isDuplicateCreator(creator: GroupedCreatorImport): boolean {
    const normalizedName = creator.name.toLocaleLowerCase();
    const slug = createSlug(creator.name);
    return (
      existingCreatorNames.has(normalizedName) ||
      (slug !== "" && existingCreatorSlugs.has(slug))
    );
  }

  function resolveProductTypeId(rawType: string): string {
    const normalized = rawType.trim().toLocaleLowerCase();
    const match = productTypes.find(
      (pt) =>
        pt.name.toLocaleLowerCase() === normalized ||
        pt.slug.toLocaleLowerCase() === normalized
    );
    if (match) return match.id;

    const fallbackOther = productTypes.find(
      (pt) => pt.slug === "other" || pt.name.toLocaleLowerCase() === "other"
    );
    return fallbackOther?.id || productTypes[0]?.id || "";
  }

  const groupedCreators = groupRowsByCreator(parsedRows);
  const rowErrors = parsedRows.filter((row) => row.error !== null);
  const rowWarnings = parsedRows.flatMap((row) =>
    row.warnings.map((w) => `Row ${row.rowNumber}: ${w}`)
  );

  const newCreators = groupedCreators.filter((c) => !isDuplicateCreator(c));
  const duplicateCreators = groupedCreators.filter((c) => isDuplicateCreator(c));

  async function runImport() {
    if (newCreators.length === 0) return;

    if (productTypes.length === 0) {
      setError(
        "No active product types found in Supabase. Add at least one product type before importing."
      );
      return;
    }

    setImporting(true);
    setError("");
    setSummary(null);

    const localRetailers = [...retailers];
    const localProducts = [...existingProducts];
    const localSlugs = new Set(existingCreatorSlugs);

    const result: ImportSummary = {
      creatorsCreated: 0,
      creatorsSkipped: duplicateCreators.length,
      productsCreated: 0,
      productsReused: 0,
      linksCreated: 0,
      linksSkipped: 0,
      errors: [],
    };

    async function ensureRetailerId(retailerName: string): Promise<string> {
      const normalized = retailerName.trim() || "Retailer";
      const existing = localRetailers.find(
        (r) => r.name.toLocaleLowerCase() === normalized.toLocaleLowerCase()
      );
      if (existing) return existing.id;

      const { data, error: insertErr } = await supabase
        .from("retailers")
        .insert({ name: normalized, status: "active" })
        .select("id")
        .single();

      if (insertErr) {
        throw new Error(
          `Could not create retailer "${normalized}": ${insertErr.message}`
        );
      }

      localRetailers.push({ id: data.id, name: normalized });
      return data.id;
    }

    for (const creator of newCreators) {
      try {
        let slug =
          createSlug(creator.name) ||
          `creator-${crypto.randomUUID().slice(0, 8)}`;
        if (localSlugs.has(slug)) {
          slug = `${slug}-${crypto.randomUUID().slice(0, 6)}`;
        }

        const { data: createdCreator, error: creatorErr } = await supabase
          .from("creators")
          .insert({
            name: creator.name,
            slug,
            bio: creator.bio || null,
            country_name: creator.countryName || null,
            follower_count: creator.followerCount,
            status: "draft",
          })
          .select("id")
          .single();

        if (creatorErr) {
          throw creatorErr;
        }

        localSlugs.add(slug);
        result.creatorsCreated++;

        for (const product of creator.products) {
          const productTypeId = resolveProductTypeId(product.productType);
          if (!productTypeId) {
            throw new Error(
              `Could not resolve product type for "${product.name}".`
            );
          }

          const existingProduct = localProducts.find(
            (p) =>
              p.product_type_id === productTypeId &&
              p.name.trim().replace(/\s+/g, " ").toLocaleLowerCase() ===
                product.name.toLocaleLowerCase()
          );

          let productId: string;

          if (!existingProduct) {
            const productSlug = createSlug(product.name) || "gear";
            const { data: createdProduct, error: productErr } = await supabase
              .from("products")
              .insert({
                name: product.name,
                slug: `${productSlug}-${crypto.randomUUID().slice(0, 8)}`,
                product_type_id: productTypeId,
                model: product.model || null,
                status: "draft",
              })
              .select("id")
              .single();

            if (productErr) {
              throw productErr;
            }

            productId = createdProduct.id;
            localProducts.push({
              id: productId,
              name: product.name,
              product_type_id: productTypeId,
            });
            result.productsCreated++;
          } else {
            productId = existingProduct.id;
            result.productsReused++;
          }

          const { data: existingGear } = await supabase
            .from("creator_gear")
            .select("id")
            .eq("creator_id", createdCreator.id)
            .eq("product_id", productId)
            .maybeSingle();

          if (!existingGear) {
            const { error: gearErr } = await supabase
              .from("creator_gear")
              .insert({
                creator_id: createdCreator.id,
                product_id: productId,
                verification_status: "unverified",
                status: "active",
              });
            if (gearErr) throw gearErr;
          }

          if (product.links.length > 0) {
            const { data: existingLinks } = await supabase
              .from("affiliate_links")
              .select("retailer_id, affiliate_url")
              .eq("product_id", productId);

            for (const link of product.links) {
              const retailerId = await ensureRetailerId(link.retailer);
              const isDuplicateLink = (existingLinks || []).some(
                (el) =>
                  el.retailer_id === retailerId ||
                  el.affiliate_url === link.url
              );

              if (isDuplicateLink) {
                result.linksSkipped++;
                continue;
              }

              const { error: linkErr } = await supabase
                .from("affiliate_links")
                .insert({
                  product_id: productId,
                  retailer_id: retailerId,
                  affiliate_url: link.url,
                  status: "active",
                });

              if (linkErr) {
                throw linkErr;
              }

              existingLinks?.push({
                retailer_id: retailerId,
                affiliate_url: link.url,
              });
              result.linksCreated++;
            }
          }
        }
      } catch (err) {
        result.errors.push(
          `${creator.name}: ${
            err instanceof Error ? err.message : "Import failed."
          }`
        );
      }
    }

    setSummary(result);
    await loadReferenceData();
    setImporting(false);
  }

  const IMPORT_BREADCRUMBS = [
    { label: "Dashboard", to: "/" },
    { label: "Creators", to: "/creators" },
    { label: "Bulk Import" },
  ];

  return (
    <div className="page">
      <PageMeta
        title="Bulk Import"
        description="Bulk import creators, gear, and product links from CSV with automatic duplicate skipping."
        path="/import"
        breadcrumbs={IMPORT_BREADCRUMBS}
      />
      <Breadcrumbs items={IMPORT_BREADCRUMBS} />
      <div className="page-header">
        <div>
          <h1>Bulk Import</h1>
          <p>
            Upload a CSV from Google Sheets or Excel. Duplicate creators are
            automatically skipped and new records start as <strong>draft</strong>.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={downloadTemplate}
        >
          Download CSV Template
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {summary && (
        <div className="success-message">
          Imported <strong>{summary.creatorsCreated}</strong> creator(s) as
          draft, skipped <strong>{summary.creatorsSkipped}</strong> duplicate(s),
          created <strong>{summary.productsCreated}</strong> product(s) (reused{" "}
          {summary.productsReused}), and added{" "}
          <strong>{summary.linksCreated}</strong> link(s) (skipped{" "}
          {summary.linksSkipped} duplicate link(s)).
          {summary.errors.length > 0 && (
            <div className="bulk-import-errors">
              {summary.errors.map((msg) => (
                <div key={msg}>{msg}</div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="form-card">
        <div className="form-field">
          <label htmlFor="csv-file-upload">Upload CSV file</label>
          <input
            id="csv-file-upload"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileUpload}
            disabled={importing}
          />
        </div>

        <div className="form-field">
          <label htmlFor="csv-paste-area">Or paste CSV content</label>
          <textarea
            id="csv-paste-area"
            rows={7}
            value={csvText}
            onChange={(e) => handleCsvChange(e.target.value)}
            placeholder="creator_name,bio,country_name,follower_count,product_name,product_type,model,retailer,product_link"
            disabled={importing}
          />
        </div>

        {headerError && <div className="error">{headerError}</div>}

        {rowWarnings.length > 0 && (
          <div className="bulk-import-warnings">
            <strong>Notes:</strong>{" "}
            {rowWarnings.slice(0, 5).join(" • ")}
            {rowWarnings.length > 5 &&
              ` (+${rowWarnings.length - 5} more)`}
          </div>
        )}

        {rowErrors.length > 0 && (
          <div className="bulk-import-warnings">
            <strong>Skipped rows:</strong>{" "}
            {rowErrors
              .slice(0, 5)
              .map((r) => `Row ${r.rowNumber}: ${r.error}`)
              .join(" • ")}
          </div>
        )}

        <div className="form-actions">
          <button
            type="button"
            onClick={runImport}
            disabled={
              importing ||
              loadingReference ||
              !!headerError ||
              newCreators.length === 0
            }
          >
            {importing
              ? "Importing..."
              : `Import ${newCreators.length} New Creator${
                  newCreators.length === 1 ? "" : "s"
                }`}
          </button>

          {csvText && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => handleCsvChange("")}
              disabled={importing}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {groupedCreators.length > 0 && (
        <>
          <div className="team-summary">
            <div className="team-summary-card">
              <span>Creators in CSV</span>
              <strong>{groupedCreators.length}</strong>
            </div>

            <div className="team-summary-card">
              <span>New (Will Import)</span>
              <strong>{newCreators.length}</strong>
            </div>

            <div className="team-summary-card">
              <span>Duplicates (Will Skip)</span>
              <strong>{duplicateCreators.length}</strong>
            </div>
          </div>

          <div className="table-card">
            <table>
              <thead>
                <tr>
                  <th>Creator</th>
                  <th>Country</th>
                  <th>Followers</th>
                  <th>Products</th>
                  <th>Links</th>
                  <th>Import Action</th>
                </tr>
              </thead>
              <tbody>
                {groupedCreators.map((creator) => {
                  const isDup = isDuplicateCreator(creator);
                  const linkCount = creator.products.reduce(
                    (sum, p) => sum + p.links.length,
                    0
                  );
                  return (
                    <tr key={creator.name}>
                      <td>
                        <strong>{creator.name}</strong>
                        {creator.bio && (
                          <div className="gear-subtext">
                            {creator.bio.slice(0, 80)}
                            {creator.bio.length > 80 ? "…" : ""}
                          </div>
                        )}
                      </td>
                      <td>{creator.countryName || "—"}</td>
                      <td>{formatFollowers(creator.followerCount)}</td>
                      <td>{creator.products.length}</td>
                      <td>{linkCount}</td>
                      <td>
                        <span
                          className={
                            isDup
                              ? "status status-inactive"
                              : "status status-active"
                          }
                        >
                          {isDup ? "Skip (Duplicate)" : "Import as Draft"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
