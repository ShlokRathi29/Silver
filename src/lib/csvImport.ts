export interface ParsedCsvRow {
  rowNumber: number;
  creatorName: string;
  bio: string;
  countryName: string;
  followerCount: number | null;
  productName: string;
  productType: string;
  model: string;
  retailer: string;
  productLink: string;
  warnings: string[];
  error: string | null;
}

export interface GroupedProductImport {
  name: string;
  productType: string;
  model: string;
  links: Array<{
    retailer: string;
    url: string;
  }>;
}

export interface GroupedCreatorImport {
  name: string;
  bio: string;
  countryName: string;
  followerCount: number | null;
  products: GroupedProductImport[];
  rowNumbers: number[];
}

/**
 * Parse RFC-4180 CSV text into a 2D array of strings.
 */
export function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  const normalized = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  currentRow.push(currentField.trim());
  if (currentRow.some((cell) => cell !== "")) {
    rows.push(currentRow);
  }

  return rows;
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_");
}

function parseFollowerCount(raw: string): { value: number | null; warning?: string } {
  const trimmed = raw.trim().replace(/,/g, "");
  if (!trimmed || trimmed === "-" || trimmed === "—") {
    return { value: null };
  }

  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*([kmb])?$/i);
  if (match) {
    const base = Number(match[1]);
    const suffix = (match[2] || "").toLowerCase();
    const multiplier =
      suffix === "b"
        ? 1_000_000_000
        : suffix === "m"
          ? 1_000_000
          : suffix === "k"
            ? 1_000
            : 1;
    const computed = Math.round(base * multiplier);
    if (Number.isSafeInteger(computed) && computed >= 0) {
      return { value: computed };
    }
  }

  return {
    value: null,
    warning: `Invalid follower count "${raw}" replaced with empty.`,
  };
}

export function inferRetailerFromUrl(url: string): string {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (hostname.includes("amazon.")) return "Amazon";
    if (hostname.includes("amzn.")) return "Amazon";
    if (hostname.includes("bhphotovideo.")) return "B&H Photo";
    if (hostname.includes("adorama.")) return "Adorama";
    if (hostname.includes("bestbuy.")) return "Best Buy";
    if (hostname.includes("flipkart.")) return "Flipkart";
    if (hostname.includes("apple.")) return "Apple";
    if (hostname.includes("sony.")) return "Sony";
    const root = hostname.split(".")[0] || "Retailer";
    return root.charAt(0).toUpperCase() + root.slice(1);
  } catch {
    return "Retailer";
  }
}

export function parseCreatorCsv(text: string): {
  rows: ParsedCsvRow[];
  headerError: string | null;
} {
  const matrix = parseCsvMatrix(text);
  if (matrix.length < 2) {
    return {
      rows: [],
      headerError: "CSV must include a header row and at least one data row.",
    };
  }

  const headers = matrix[0].map(normalizeHeader);

  const findIndex = (aliases: string[]) =>
    headers.findIndex((h) => aliases.includes(h));

  const idxCreator = findIndex(["creator_name", "creator", "name"]);
  const idxBio = findIndex(["bio", "description", "about"]);
  const idxCountry = findIndex(["country_name", "country", "location"]);
  const idxFollowers = findIndex([
    "follower_count",
    "followers",
    "subscribers",
    "sub",
    "subs",
  ]);
  const idxProduct = findIndex(["product_name", "product", "gear", "gear_name"]);
  const idxProductType = findIndex([
    "product_type",
    "type",
    "category",
    "gear_type",
  ]);
  const idxModel = findIndex(["model", "product_model"]);
  const idxRetailer = findIndex(["retailer", "store", "shop"]);
  const idxLink = findIndex([
    "product_link",
    "affiliate_url",
    "affiliate_link",
    "link",
    "url",
  ]);

  if (idxCreator === -1) {
    return {
      rows: [],
      headerError:
        'Missing required "creator_name" (or "creator") column in CSV header.',
    };
  }

  const rows: ParsedCsvRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const cells = matrix[i];
    const rowNumber = i + 1;
    const warnings: string[] = [];

    const creatorName = (cells[idxCreator] || "").trim().replace(/\s+/g, " ");
    if (!creatorName) {
      rows.push({
        rowNumber,
        creatorName: "",
        bio: "",
        countryName: "",
        followerCount: null,
        productName: "",
        productType: "",
        model: "",
        retailer: "",
        productLink: "",
        warnings,
        error: "Missing creator_name.",
      });
      continue;
    }

    const bio = idxBio >= 0 ? (cells[idxBio] || "").trim() : "";
    const countryName = idxCountry >= 0 ? (cells[idxCountry] || "").trim() : "";

    let followerCount: number | null = null;
    if (idxFollowers >= 0 && cells[idxFollowers]) {
      const parsed = parseFollowerCount(cells[idxFollowers]);
      followerCount = parsed.value;
      if (parsed.warning) {
        warnings.push(parsed.warning);
      }
    }

    const productName =
      idxProduct >= 0 ? (cells[idxProduct] || "").trim().replace(/\s+/g, " ") : "";
    const productType =
      idxProductType >= 0 ? (cells[idxProductType] || "").trim() : "";
    const model = idxModel >= 0 ? (cells[idxModel] || "").trim() : "";

    let productLink = idxLink >= 0 ? (cells[idxLink] || "").trim() : "";
    if (productLink) {
      try {
        const parsedUrl = new URL(productLink);
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
          warnings.push(`Ignored non-http(s) link "${productLink}".`);
          productLink = "";
        }
      } catch {
        warnings.push(`Ignored invalid URL "${productLink}".`);
        productLink = "";
      }
    }

    let retailer = idxRetailer >= 0 ? (cells[idxRetailer] || "").trim() : "";
    if (productLink && !retailer) {
      retailer = inferRetailerFromUrl(productLink);
    }

    rows.push({
      rowNumber,
      creatorName,
      bio,
      countryName,
      followerCount,
      productName,
      productType,
      model,
      retailer,
      productLink,
      warnings,
      error: null,
    });
  }

  return { rows, headerError: null };
}

export function groupRowsByCreator(
  rows: ParsedCsvRow[]
): GroupedCreatorImport[] {
  const creatorMap = new Map<string, GroupedCreatorImport>();

  for (const row of rows) {
    if (row.error || !row.creatorName) {
      continue;
    }

    const creatorKey = row.creatorName.toLocaleLowerCase();
    let creator = creatorMap.get(creatorKey);
    if (!creator) {
      creator = {
        name: row.creatorName,
        bio: row.bio,
        countryName: row.countryName,
        followerCount: row.followerCount,
        products: [],
        rowNumbers: [],
      };
      creatorMap.set(creatorKey, creator);
    } else {
      if (!creator.bio && row.bio) creator.bio = row.bio;
      if (!creator.countryName && row.countryName) {
        creator.countryName = row.countryName;
      }
      if (creator.followerCount === null && row.followerCount !== null) {
        creator.followerCount = row.followerCount;
      }
    }

    creator.rowNumbers.push(row.rowNumber);

    if (row.productName) {
      const productType = row.productType || "Other";
      const productKey = `${row.productName.toLocaleLowerCase()}::${productType.toLocaleLowerCase()}`;
      let product = creator.products.find(
        (p) =>
          `${p.name.toLocaleLowerCase()}::${p.productType.toLocaleLowerCase()}` ===
          productKey
      );
      if (!product) {
        product = {
          name: row.productName,
          productType,
          model: row.model,
          links: [],
        };
        creator.products.push(product);
      } else if (!product.model && row.model) {
        product.model = row.model;
      }

      if (row.productLink) {
        const retailer = row.retailer || inferRetailerFromUrl(row.productLink);
        const alreadyListed = product.links.some(
          (l) =>
            l.retailer.toLocaleLowerCase() === retailer.toLocaleLowerCase() ||
            l.url === row.productLink
        );
        if (!alreadyListed) {
          product.links.push({
            retailer,
            url: row.productLink,
          });
        }
      }
    }
  }

  return Array.from(creatorMap.values());
}

export const SAMPLE_CREATOR_CSV = `creator_name,bio,country_name,follower_count,product_name,product_type,model,retailer,product_link
MKBHD,"Tech reviewer and filmmaker covering consumer electronics.",United States,19500000,RED V-RAPTOR 8K VV,Camera,V-RAPTOR,B&H Photo,https://www.bhphotovideo.com/c/product/1661234-REG/red_digital_cinema_710_0333_v_raptor_8k_vv_production.html
MKBHD,"Tech reviewer and filmmaker covering consumer electronics.",United States,19500000,Shure SM7B,Microphone,SM7B,Amazon,https://www.amazon.com/dp/B0002E4Z8M
Ali Abdaal,"Productivity YouTuber, author, and former doctor.",United Kingdom,6000000,Sony FX3,Camera,ILME-FX3,Amazon,https://www.amazon.com/dp/B08X36V44Q
`;
