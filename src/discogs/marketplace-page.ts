import { is, selectAll, selectOne } from "css-select";
import { ElementType, parseDocument } from "htmlparser2";

import { AppError } from "../errors/app-error.js";
import {
  mediaConditionLabels,
  mediaGrades,
  type MarketplaceOffer,
} from "../domain/marketplace.js";

export interface MarketplacePage {
  items: MarketplaceOffer[];
  start: number;
  end: number;
  total: number;
}

type DomDocument = ReturnType<typeof parseDocument>;
type DomNode = DomDocument["children"][number];
type DomElement = Extract<DomNode, { attribs: Record<string, string> }>;

function findOne(
  selector: string,
  root: DomDocument | DomElement,
): DomElement | null {
  return selectOne<DomNode, DomElement>(selector, root);
}

function findAll(
  selector: string,
  root: DomDocument | DomElement,
): DomElement[] {
  return selectAll<DomNode, DomElement>(selector, root);
}

export function gradeRank(value: string | null): number {
  return mediaGrades.findIndex(
    (grade) => mediaConditionLabels[grade] === value,
  );
}

export function parseMarketplacePage(
  html: string,
  releaseId: number,
  sourceUrl: string,
  source: "web" | "html",
): MarketplacePage {
  const doc = parseDocument(html);
  const clean = (value: string) => value.replace(/\s+/gu, " ").trim();
  const paginationNode = findOne(".pagination_total", doc);
  const pagination = clean(
    paginationNode === null ? "" : extractText(paginationNode),
  ).replaceAll(",", "");
  const range = /^(\d+)\s*[–-]\s*(\d+)\s+of\s+(\d+)$/u.exec(pagination);
  const zero = /^(?:0|0\s+of\s+0|0\s*[–-]\s*0\s+of\s+0)$/u.test(pagination);
  const releasePath = new RegExp(
    `^/(?:sell/release|release)/${String(releaseId)}(?:-|/|$)`,
    "u",
  );
  const pageMatches = findAll("a[href]", doc).some((link) => {
    const url = parseDiscogsUrl(attr(link, "href"));
    return (
      url !== undefined &&
      url.origin === "https://www.discogs.com" &&
      releasePath.test(url.pathname)
    );
  });
  // PJAX fragments omit the profile heading. Validate release links, row IDs,
  // pagination, and row counts rather than requiring a full document shell.
  if (!pageMatches || (!range && !zero)) {
    throw invalidPage();
  }
  const start = Number(range?.[1] ?? 0);
  const end = Number(range?.[2] ?? 0);
  const total = Number(range?.[3] ?? 0);
  if (
    ![start, end, total].every(Number.isSafeInteger) ||
    end < start ||
    end > total ||
    (total > 0 && start < 1)
  )
    throw invalidPage();
  const items: MarketplaceOffer[] = [];
  const seen = new Set<number>();
  const readAt = new Date().toISOString();
  for (const row of findAll("tr[data-release-id]", doc)) {
    if (attr(row, "data-release-id") !== String(releaseId)) throw invalidPage();
    const titleLink = findOne("a.item_description_title", row);
    const href = titleLink === null ? undefined : attr(titleLink, "href");
    const url = parseDiscogsUrl(href);
    const idText =
      url === undefined
        ? undefined
        : /^\/sell\/item\/(\d+)$/u.exec(url.pathname)?.[1];
    const id = Number(idText);
    const priceNode = findOne(".item_price .price", row);
    const priceText =
      priceNode === null ? "" : (attr(priceNode, "data-pricevalue") ?? "");
    const currency =
      priceNode === null ? "" : (attr(priceNode, "data-currency") ?? "");
    const price = Number(priceText);
    const conditionNode = findOne(".item_condition", row);
    const condition = clean(
      conditionNode === null
        ? ""
        : extractText(
            conditionNode,
            ".mplabel, .has-tooltip, .item_sleeve_condition",
          ),
    );
    const sellerNode = findOne('.seller_info a[href^="/seller/"]', row);
    const seller = clean(sellerNode === null ? "" : extractText(sellerNode));
    if (
      url === undefined ||
      url.origin !== "https://www.discogs.com" ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      seen.has(id) ||
      !/^\d+(?:\.\d+)?$/u.test(priceText) ||
      !Number.isFinite(price) ||
      price > Number.MAX_SAFE_INTEGER ||
      !/^[A-Z]{3}$/u.test(currency) ||
      gradeRank(condition) < 0 ||
      !seller
    )
      throw invalidPage();
    seen.add(id);
    const ratingText = findAll(".seller_info strong", row)
      .map((node) => clean(extractText(node)))
      .find((text) => /^\d+(?:\.\d+)?%$/u.test(text));
    const rating =
      ratingText === undefined ? null : Number(ratingText.slice(0, -1));
    if (rating !== null && rating > 100) throw invalidPage();
    const feedbackNode = findOne('a[href^="/sell/seller_feedback/"]', row);
    const feedbackText = clean(
      feedbackNode === null ? "" : extractText(feedbackNode),
    );
    const feedback = /^(\d[\d,]*)\s+ratings?$/u.exec(feedbackText)?.[1];
    const feedbackCount =
      feedback === undefined ? null : Number(feedback.replaceAll(",", ""));
    if (feedbackCount !== null && !Number.isSafeInteger(feedbackCount)) {
      throw invalidPage();
    }
    const shipsFrom =
      findAll(".seller_info li", row)
        .map((node) => clean(extractText(node)))
        .find((text) => text.startsWith("Ships From:"))
        ?.slice("Ships From:".length)
        .trim() || null;
    const sleeveNode = findOne(".item_sleeve_condition", row);
    const commentNodes = findAll(
      ".item_description > p.hide_mobile:not(.label_and_cat)",
      row,
    );
    const shippingNode = findOne(".item_price .item_shipping", row);
    const cartNodes = findAll(".item_add_to_cart", row);
    items.push({
      id,
      releaseId,
      price: { value: price, currency },
      condition,
      sleeveCondition:
        clean(sleeveNode === null ? "" : extractText(sleeveNode)) || null,
      comments:
        clean(commentNodes.map((node) => extractText(node)).join("")) || null,
      shipsFrom,
      seller: {
        username: seller,
        rating,
        feedbackCount,
      },
      shippingText:
        clean(shippingNode === null ? "" : extractText(shippingNode)) || null,
      availability: /Unavailable in /u.test(
        clean(cartNodes.map((node) => extractText(node)).join("")),
      )
        ? "unavailable"
        : "listed",
      marketplaceUrl: `https://www.discogs.com/sell/item/${String(id)}`,
      source,
      sourceUrl,
      readAt,
    });
  }
  if (items.length !== (total === 0 ? 0 : end - start + 1)) throw invalidPage();
  return { items, start, end, total };
}

function attr(element: DomElement, name: string): string | undefined {
  return element.attribs[name];
}

function extractText(node: DomNode, excludeSelector?: string): string {
  if (
    node.type === ElementType.ElementType.Text &&
    "data" in node &&
    typeof node.data === "string"
  ) {
    return node.data;
  }
  if ("children" in node && Array.isArray(node.children)) {
    if (
      excludeSelector !== undefined &&
      "attribs" in node &&
      is(node, excludeSelector)
    ) {
      return "";
    }
    return node.children
      .map((child) => extractText(child, excludeSelector))
      .join("");
  }
  return "";
}

function parseDiscogsUrl(href: string | undefined): URL | undefined {
  if (href === undefined) return undefined;
  try {
    return new URL(href, "https://www.discogs.com");
  } catch {
    return undefined;
  }
}

function invalidPage(): AppError {
  return new AppError({
    kind: "upstream",
    code: "GROOVECTL_MARKETPLACE_PAGE_INVALID",
    message: "The page is not a recognized Marketplace page for this release.",
    remediation:
      "Check the release, language, page format, and whether Discogs returned a challenge or login page.",
  });
}
