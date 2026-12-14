import { useCallback, useEffect, useState } from "react";
import Breadcrumbs from "../components/Breadcrumbs";
import PageMeta from "../components/PageMeta";
import { supabase } from "../lib/supabase";

const GEAR_BREADCRUMBS = [
  { label: "Dashboard", to: "/" },
  { label: "Gear" },
];
import { createSlug, formatDate } from "../lib/utils";
import type {
  AffiliateLinkForm,
  ProductType,
  Retailer,
} from "../types";

type GearItem = {
  id: string;
  name: string;
  slug: string;
  product_type_id: string | null;
  model: string | null;
  description: string | null;
  image_url: string | null;
  status: string;
  created_at: string;
  creator_count: number;
  link_count: number;
};

type CreatorOption = {
  id: string;
  name: string;
};

const newAffiliateLink = (): AffiliateLinkForm => ({
  retailer_id: "",
  affiliate_url: "",
});

export default function Gear() {
  const [gearList, setGearList] = useState<GearItem[]>([]);
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [creators, setCreators] = useState<CreatorOption[]>([]);

  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [editingGearId, setEditingGearId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [productTypeId, setProductTypeId] = useState("");
  const [model, setModel] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [selectedCreatorIds, setSelectedCreatorIds] = useState<string[]>([]);
  const [initialCreatorIds, setInitialCreatorIds] = useState<string[]>([]);
  const [links, setLinks] = useState<AffiliateLinkForm[]>([newAffiliateLink()]);
  const [removedLinkIds, setRemovedLinkIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchGearData = useCallback(async () => {
    const [productsRes, typesRes, retailersRes, creatorsRes, gearLinksRes, affLinksRes] =
      await Promise.all([
        supabase
          .from("products")
          .select(
            "id, name, slug, product_type_id, model, description, image_url, status, created_at"
          )
          .order("created_at", { ascending: false }),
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
        supabase
          .from("creators")
          .select("id, name")
          .order("name"),
        supabase.from("creator_gear").select("product_id"),
        supabase.from("affiliate_links").select("product_id"),
      ]);

    if (productsRes.error) {
      setError(productsRes.error.message);
      return;
    }

    const creatorCounts = new Map<string, number>();
    for (const row of gearLinksRes.data || []) {
      creatorCounts.set(row.product_id, (creatorCounts.get(row.product_id) || 0) + 1);
    }

    const linkCounts = new Map<string, number>();
    for (const row of affLinksRes.data || []) {
      linkCounts.set(row.product_id, (linkCounts.get(row.product_id) || 0) + 1);
    }

    const mapped: GearItem[] = (productsRes.data || []).map((item) => ({
      ...item,
      creator_count: creatorCounts.get(item.id) || 0,
      link_count: linkCounts.get(item.id) || 0,
    }));

    setGearList(mapped);
    setProductTypes(typesRes.data || []);
    setRetailers(retailersRes.data || []);
    setCreators(creatorsRes.data || []);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => fetchGearData());
  }, [fetchGearData]);

  function resetForm() {
    setEditingGearId(null);
    setName("");
    setProductTypeId("");
    setModel("");
    setDescription("");
    setImageUrl("");
    setSelectedCreatorIds([]);
    setInitialCreatorIds([]);
    setLinks([newAffiliateLink()]);
    setRemovedLinkIds([]);
    setError("");
  }

  function openAddForm() {
    resetForm();
    setShowForm(true);
  }

  function closeForm() {
    resetForm();
    setShowForm(false);
  }

  function addAffiliateLink() {
    setLinks((current) => [...current, newAffiliateLink()]);
  }

  function removeAffiliateLink(index: number) {
    setLinks((current) => {
      const target = current[index];
      if (target?.id) {
        setRemovedLinkIds((ids) =>
          ids.includes(target.id!) ? ids : [...ids, target.id!]
        );
      }
      return current.filter((_, i) => i !== index);
    });
  }

  function updateAffiliateLink(
    index: number,
    field: keyof AffiliateLinkForm,
    value: string
  ) {
    setLinks((current) =>
      current.map((link, i) =>
        i === index ? { ...link, [field]: value } : link
      )
    );
  }

  function toggleCreatorSelection(creatorId: string) {
    setSelectedCreatorIds((current) =>
      current.includes(creatorId)
        ? current.filter((id) => id !== creatorId)
        : [...current, creatorId]
    );
  }

  async function getRetailerId(retailerName: string): Promise<string> {
    const normalizedName = retailerName.trim();
    if (!normalizedName) {
      throw new Error("Retailer is required.");
    }

    const existing = retailers.find(
      (retailer) =>
        retailer.name.toLowerCase() === normalizedName.toLowerCase()
    );
    if (existing) {
      return existing.id;
    }

    const { data, error } = await supabase
      .from("retailers")
      .insert({ name: normalizedName, status: "active" })
      .select("id")
      .single();

    if (error) {
      throw new Error(
        `Could not create retailer "${normalizedName}": ${error.message}`
      );
    }

    setRetailers((current) => [
      ...current,
      { id: data.id, name: normalizedName },
    ]);

    return data.id;
  }

  async function saveGear(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const normalizedName = name.trim().replace(/\s+/g, " ");
      if (!normalizedName) {
        throw new Error("Gear name is required.");
      }
      if (!productTypeId) {
        throw new Error("Product type is required.");
      }

      const trimmedImageUrl = imageUrl.trim();
      if (trimmedImageUrl) {
        let parsedImg: URL;
        try {
          parsedImg = new URL(trimmedImageUrl);
        } catch {
          throw new Error("Enter a valid image URL.");
        }
        if (parsedImg.protocol !== "http:" && parsedImg.protocol !== "https:") {
          throw new Error("Image URL must start with http:// or https://.");
        }
      }

      const duplicate = gearList.find(
        (item) =>
          item.id !== editingGearId &&
          item.product_type_id === productTypeId &&
          item.name.trim().replace(/\s+/g, " ").toLocaleLowerCase() ===
            normalizedName.toLocaleLowerCase()
      );
      if (duplicate) {
        throw new Error(
          `Gear "${duplicate.name}" with the same product type already exists.`
        );
      }

      const seenRetailers = new Set<string>();
      for (const link of links) {
        const retailerName = link.retailer_id.trim();
        const affiliateUrl = link.affiliate_url.trim();
        if (!retailerName && !affiliateUrl) {
          if (link.id) {
            throw new Error(
              "Use Remove on an existing affiliate link instead of clearing its fields."
            );
          }
          continue;
        }
        if (!retailerName || !affiliateUrl) {
          throw new Error("Each affiliate link needs both a retailer and a URL.");
        }

        let parsedUrl: URL;
        try {
          parsedUrl = new URL(affiliateUrl);
        } catch {
          throw new Error(`Enter a valid URL for ${retailerName}.`);
        }
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
          throw new Error(
            `Affiliate URLs for ${retailerName} must start with http:// or https://.`
          );
        }

        const retailerKey = retailerName.toLocaleLowerCase();
        if (seenRetailers.has(retailerKey)) {
          throw new Error(
            `Retailer "${retailerName}" is listed more than once for this gear.`
          );
        }
        seenRetailers.add(retailerKey);
      }

      let productId = editingGearId;

      if (editingGearId) {
        const { error: updateError } = await supabase
          .from("products")
          .update({
            name: normalizedName,
            product_type_id: productTypeId,
            model: model.trim() || null,
            description: description.trim() || null,
            image_url: trimmedImageUrl || null,
          })
          .eq("id", editingGearId);

        if (updateError) {
          throw updateError;
        }
      } else {
        const baseSlug = createSlug(normalizedName) || "gear";
        const { data, error: insertError } = await supabase
          .from("products")
          .insert({
            name: normalizedName,
            slug: `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`,
            product_type_id: productTypeId,
            model: model.trim() || null,
            description: description.trim() || null,
            image_url: trimmedImageUrl || null,
            status: "draft",
          })
          .select("id")
          .single();

        if (insertError) {
          throw insertError;
        }
        productId = data.id;
      }

      if (!productId) {
        throw new Error("Could not determine gear ID.");
      }

      // Sync removed affiliate links
      if (removedLinkIds.length > 0) {
        const { error: deleteLinksError } = await supabase
          .from("affiliate_links")
          .delete()
          .in("id", removedLinkIds);

        if (deleteLinksError) {
          throw deleteLinksError;
        }
      }

      // Upsert affiliate links
      for (const link of links) {
        const retailerName = link.retailer_id.trim();
        const affiliateUrl = link.affiliate_url.trim();
        if (!retailerName || !affiliateUrl) {
          continue;
        }

        const retailerId = await getRetailerId(retailerName);

        if (link.id) {
          const { error: linkUpdateError } = await supabase
            .from("affiliate_links")
            .update({
              retailer_id: retailerId,
              affiliate_url: affiliateUrl,
              status: "active",
            })
            .eq("id", link.id);
          if (linkUpdateError) throw linkUpdateError;
        } else {
          const { error: linkInsertError } = await supabase
            .from("affiliate_links")
            .insert({
              product_id: productId,
              retailer_id: retailerId,
              affiliate_url: affiliateUrl,
              status: "active",
            });
          if (linkInsertError) throw linkInsertError;
        }
      }

      // Sync creator_gear associations
      const creatorsToRemove = initialCreatorIds.filter(
        (id) => !selectedCreatorIds.includes(id)
      );
      if (creatorsToRemove.length > 0) {
        const { error: removeGearError } = await supabase
          .from("creator_gear")
          .delete()
          .eq("product_id", productId)
          .in("creator_id", creatorsToRemove);
        if (removeGearError) throw removeGearError;
      }

      const creatorsToAdd = selectedCreatorIds.filter(
        (id) => !initialCreatorIds.includes(id)
      );
      if (creatorsToAdd.length > 0) {
        const rows = creatorsToAdd.map((creatorId) => ({
          creator_id: creatorId,
          product_id: productId,
          verification_status: "unverified",
          status: "active",
        }));
        const { error: addGearError } = await supabase
          .from("creator_gear")
          .insert(rows);
        if (addGearError) throw addGearError;
      }

      await fetchGearData();
      closeForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save gear.");
    } finally {
      setLoading(false);
    }
  }

  async function editGear(item: GearItem) {
    setLoading(true);
    setError("");

    try {
      const [linksRes, gearCreatorsRes] = await Promise.all([
        supabase
          .from("affiliate_links")
          .select("id, retailer_id, affiliate_url")
          .eq("product_id", item.id),
        supabase
          .from("creator_gear")
          .select("creator_id")
          .eq("product_id", item.id),
      ]);

      if (linksRes.error) throw linksRes.error;
      if (gearCreatorsRes.error) throw gearCreatorsRes.error;

      const convertedLinks: AffiliateLinkForm[] = (linksRes.data || []).map(
        (link) => {
          const retailer = retailers.find((r) => r.id === link.retailer_id);
          return {
            id: link.id,
            retailer_id: retailer?.name || "",
            affiliate_url: link.affiliate_url || "",
          };
        }
      );

      const linkedCreatorIds = (gearCreatorsRes.data || []).map(
        (row) => row.creator_id
      );

      setEditingGearId(item.id);
      setName(item.name);
      setProductTypeId(item.product_type_id || "");
      setModel(item.model || "");
      setDescription(item.description || "");
      setImageUrl(item.image_url || "");
      setLinks(convertedLinks.length > 0 ? convertedLinks : [newAffiliateLink()]);
      setRemovedLinkIds([]);
      setSelectedCreatorIds(linkedCreatorIds);
      setInitialCreatorIds(linkedCreatorIds);
      setShowForm(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load gear.");
    } finally {
      setLoading(false);
    }
  }

  async function togglePublishStatus(item: GearItem) {
    const isPublished = item.status === "published";
    const nextStatus = isPublished ? "draft" : "published";

    const confirmed = window.confirm(
      isPublished
        ? `Unpublish "${item.name}"?\n\nIt will no longer appear on the public CreatorGear website.`
        : `Publish "${item.name}"?\n\nMake sure the gear details and affiliate links have been reviewed.`
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");

    try {
      const { error: updateError } = await supabase
        .from("products")
        .update({ status: nextStatus })
        .eq("id", item.id);

      if (updateError) throw updateError;
      await fetchGearData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update gear status."
      );
    } finally {
      setLoading(false);
    }
  }

  async function removeGear(item: GearItem) {
    const confirmed = window.confirm(
      `Remove "${item.name}"?\n\nThis will permanently delete this gear item, its affiliate links, and its creator associations.`
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");

    try {
      const { error: linkDeleteError } = await supabase
        .from("affiliate_links")
        .delete()
        .eq("product_id", item.id);
      if (linkDeleteError) throw linkDeleteError;

      const { error: gearDeleteError } = await supabase
        .from("creator_gear")
        .delete()
        .eq("product_id", item.id);
      if (gearDeleteError) throw gearDeleteError;

      const { error: productDeleteError } = await supabase
        .from("products")
        .delete()
        .eq("id", item.id);
      if (productDeleteError) throw productDeleteError;

      await fetchGearData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove gear.");
    } finally {
      setLoading(false);
    }
  }

  const productTypeMap = new Map(productTypes.map((pt) => [pt.id, pt.name]));

  const filteredGear = gearList.filter((item) => {
    const query = search.trim().toLocaleLowerCase();
    const typeName = item.product_type_id
      ? productTypeMap.get(item.product_type_id) || ""
      : "";
    const matchesQuery =
      !query ||
      item.name.toLocaleLowerCase().includes(query) ||
      (item.model || "").toLocaleLowerCase().includes(query) ||
      typeName.toLocaleLowerCase().includes(query);
    const matchesStatus =
      statusFilter === "all" || item.status === statusFilter;
    return matchesQuery && matchesStatus;
  });

  return (
    <div className="page">
      <PageMeta
        title="Gear"
        description="Add, edit, publish, and remove gear/products and retailer affiliate links in CreatorGear."
        path="/gear"
        breadcrumbs={GEAR_BREADCRUMBS}
      />
      <Breadcrumbs items={GEAR_BREADCRUMBS} />
      <div className="page-header">
        <div>
          <h1>Gear</h1>
          <p>Add, edit, publish, and remove gear/products and affiliate links.</p>
        </div>

        <button
          type="button"
          onClick={showForm ? closeForm : openAddForm}
        >
          {showForm ? "Cancel" : "+ Add Gear"}
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      {showForm && (
        <div className="form-card">
          <h2>{editingGearId ? "Edit Gear" : "Add Gear"}</h2>

          <form onSubmit={saveGear}>
            <div className="form-field">
              <label htmlFor="gear-name">Gear Name</label>
              <input
                id="gear-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sony FX3"
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="gear-type">Product Type</label>
              <select
                id="gear-type"
                value={productTypeId}
                onChange={(e) => setProductTypeId(e.target.value)}
                required
              >
                <option value="">Select product type</option>
                {productTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="gear-model">Model (optional)</label>
              <input
                id="gear-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. ILME-FX3"
              />
            </div>

            <div className="form-field">
              <label htmlFor="gear-description">Description (optional)</label>
              <textarea
                id="gear-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short notes or specs about this gear"
                rows={3}
              />
            </div>

            <div className="form-field">
              <label htmlFor="gear-image">Image URL (optional)</label>
              <input
                id="gear-image"
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/image.jpg"
              />
            </div>

            {creators.length > 0 && (
              <div className="form-field">
                <label>Linked Creators (optional)</label>
                <div className="gear-creator-grid">
                  {creators.map((creator) => {
                    const checked = selectedCreatorIds.includes(creator.id);
                    return (
                      <label key={creator.id} className="gear-creator-chip">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCreatorSelection(creator.id)}
                        />
                        <span>{creator.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="products-section">
              <div className="section-heading">
                <h3>Affiliate Links</h3>
                <p>Add retailer-specific purchase links for this gear.</p>
              </div>

              {links.map((link, index) => (
                <div
                  className="affiliate-card"
                  key={link.id || `new-link-${index}`}
                >
                  <div className="form-field">
                    <label>Retailer</label>
                    <input
                      type="text"
                      value={link.retailer_id}
                      onChange={(e) =>
                        updateAffiliateLink(index, "retailer_id", e.target.value)
                      }
                      placeholder="e.g. Amazon, B&H Photo"
                    />
                  </div>

                  <div className="form-field">
                    <label>Affiliate URL</label>
                    <input
                      type="url"
                      value={link.affiliate_url}
                      onChange={(e) =>
                        updateAffiliateLink(
                          index,
                          "affiliate_url",
                          e.target.value
                        )
                      }
                      placeholder="https://..."
                    />
                  </div>

                  {links.length > 1 && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => removeAffiliateLink(index)}
                    >
                      Remove Link
                    </button>
                  )}
                </div>
              ))}

              <button
                type="button"
                className="secondary-button"
                onClick={addAffiliateLink}
              >
                + Add Affiliate Link
              </button>
            </div>

            <div className="form-actions">
              <button type="submit" disabled={loading}>
                {loading
                  ? "Saving..."
                  : editingGearId
                    ? "Update Gear"
                    : "Save Gear"}
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={closeForm}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="creator-toolbar">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search gear, models, or types"
          aria-label="Search gear, models, or types"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter gear by status"
        >
          <option value="all">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="archived">Archived</option>
        </select>
        <span>
          {filteredGear.length} of {gearList.length} gear items
        </span>
      </div>

      <div className="table-card">
        {gearList.length === 0 ? (
          <div className="empty-state">
            <h3>No gear yet</h3>
            <p>Add your first gear item to get started.</p>
          </div>
        ) : filteredGear.length === 0 ? (
          <div className="empty-state">
            <h3>No matching gear</h3>
            <p>Try another search or status filter.</p>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Gear</th>
                <th>Type</th>
                <th>Creators</th>
                <th>Links</th>
                <th>Status</th>
                <th>Added</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredGear.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong>
                    {item.model && (
                      <div className="gear-subtext">{item.model}</div>
                    )}
                  </td>

                  <td>
                    {item.product_type_id
                      ? productTypeMap.get(item.product_type_id) || "—"
                      : "—"}
                  </td>

                  <td>{item.creator_count}</td>

                  <td>{item.link_count}</td>

                  <td>
                    <span className="status">{item.status}</span>
                  </td>

                  <td>{formatDate(item.created_at)}</td>

                  <td>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="edit-button"
                        onClick={() => editGear(item)}
                        disabled={loading}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="edit-button"
                        onClick={() => togglePublishStatus(item)}
                        disabled={loading}
                      >
                        {item.status === "published" ? "Unpublish" : "Publish"}
                      </button>

                      <button
                        type="button"
                        className="delete-button"
                        onClick={() => removeGear(item)}
                        disabled={loading}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
