export {};

const storefront = "https://divinecollide.com/api/2026-10/graphql.json";
const storageKey = "divine-collide-bag";

interface Money { amount: string; currencyCode: string; }
interface Variant {
  id: string;
  title: string;
  availableForSale: boolean;
  price: Money;
  image: { url: string; altText: string | null } | null;
}
interface Product {
  handle: string;
  title: string;
  featuredImage: { url: string; altText: string | null; width: number | null; height: number | null } | null;
  variants: { nodes: Variant[]; pageInfo: { hasNextPage: boolean } };
}
interface ProductPage {
  products: { nodes: Product[]; pageInfo: { endCursor: string | null; hasNextPage: boolean } };
}
interface BagLine { id: string; quantity: number; }
interface Item { name: string; variant: Variant; }

const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);

async function request<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await fetch(storefront, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error("Shopify is unavailable.");
  const result = await response.json() as { data?: T; errors?: { message: string }[] };
  if (!result.data || result.errors?.length) throw new Error("Shopify could not complete the request.");
  return result.data;
}

function shopImage(source: string): URL | null {
  try {
    const url = new URL(source);
    if (url.protocol !== "https:" || !["cdn.shopify.com", "divinecollide.com"].includes(url.hostname)) return null;
    url.searchParams.set("width", "720");
    return url;
  } catch { return null; }
}

async function loadCatalog(): Promise<Product[]> {
  const catalog: Product[] = [];
  let cursor: string | null = null;
  do {
    const page: ProductPage = await request<ProductPage>(`query($cursor: String) {
      products(first: 20, after: $cursor) {
        nodes {
          handle title featuredImage { url altText width height }
          variants(first: 30) {
            nodes { id title availableForSale price { amount currencyCode } image { url altText } }
            pageInfo { hasNextPage }
          }
        }
        pageInfo { endCursor hasNextPage }
      }
    }`, { cursor });
    catalog.push(...page.products.nodes);
    const next = page.products.pageInfo;
    if (!next.hasNextPage) break;
    if (!next.endCursor || next.endCursor === cursor) throw new Error("The catalog could not be loaded completely.");
    cursor = next.endCursor;
  } while (cursor);
  return catalog;
}

const status = document.querySelector<HTMLElement>("[data-shop-status]");
const openBag = document.querySelector<HTMLButtonElement>("[data-open-bag]");
const bagCount = document.querySelector<HTMLElement>("[data-bag-count]");
const bag = document.querySelector<HTMLDialogElement>("#shop-bag");
const bagLines = document.querySelector<HTMLUListElement>("[data-bag-lines]");
const bagEmpty = document.querySelector<HTMLElement>("[data-bag-empty]");
const bagSummary = document.querySelector<HTMLElement>("[data-bag-summary]");
const bagTotal = document.querySelector<HTMLElement>("[data-bag-total]");
const bagStatus = document.querySelector<HTMLElement>("[data-bag-status]");
const checkout = document.querySelector<HTMLButtonElement>("[data-checkout]");
const checkoutFallback = document.querySelector<HTMLAnchorElement>("[data-checkout-fallback]");

if (status && openBag && bagCount && bag && bagLines && bagEmpty && bagSummary && bagTotal && bagStatus && checkout && checkoutFallback) {
  const items = new Map<string, Item>();
  const contents = new Map<string, number>();
  let checkingOut = false;

  const totals = () => {
    let units = 0;
    let subtotal = 0;
    let currency = "USD";
    for (const [id, quantity] of contents) {
      const item = items.get(id);
      if (!item) continue;
      units += quantity;
      subtotal += Number(item.variant.price.amount) * quantity;
      currency = item.variant.price.currencyCode;
    }
    bagCount.textContent = String(units);
    bagTotal.textContent = formatMoney(subtotal, currency);
    bagEmpty.hidden = units > 0;
    bagSummary.hidden = units === 0;
  };

  const persist = () => {
    try {
      const lines = [...contents].map(([id, quantity]) => ({ id, quantity }));
      sessionStorage.setItem(storageKey, JSON.stringify(lines));
    } catch { /* The current bag still works when browser storage is disabled. */ }
  };

  const render = () => {
    bagLines.replaceChildren();
    for (const [id, quantity] of contents) {
      const item = items.get(id);
      if (!item) continue;

      const line = document.createElement("li");
      const information = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = item.name;
      information.append(name);
      const detail = document.createElement("p");
      detail.textContent = item.variant.title === "Default Title" ? "Signed paperback" : item.variant.title;
      information.append(detail);

      const controls = document.createElement("div");
      controls.className = "bag-line-controls";
      const quantityLabel = document.createElement("label");
      const quantityText = document.createElement("span");
      quantityText.textContent = "Quantity";
      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.max = "99";
      input.step = "1";
      input.value = String(quantity);
      input.setAttribute("aria-label", `Quantity for ${item.name} ${item.variant.title}`);
      quantityLabel.append(quantityText, input);
      const price = document.createElement("strong");
      const updatePrice = (count: number) => {
        price.textContent = formatMoney(Number(item.variant.price.amount) * count, item.variant.price.currencyCode);
      };
      updatePrice(quantity);
      const commitQuantity = (count: number) => {
        contents.set(id, count);
        updatePrice(count);
        persist();
        totals();
        bagStatus.textContent = "";
      };
      input.addEventListener("input", () => {
        const count = input.valueAsNumber;
        if (Number.isInteger(count) && count >= 1 && count <= 99) commitQuantity(count);
      });
      input.addEventListener("change", () => {
        const count = Math.min(99, Math.max(1, Math.floor(Number(input.value) || 1)));
        input.value = String(count);
        commitQuantity(count);
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "screening-link";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${item.name} ${item.variant.title}`);
      remove.addEventListener("click", () => {
        contents.delete(id);
        persist();
        render();
        bagStatus.textContent = "";
        const nextControl = bagLines.querySelector<HTMLInputElement>("input") ?? bag.querySelector<HTMLButtonElement>(".viewer-close");
        nextControl?.focus();
      });
      controls.append(quantityLabel, price, remove);
      line.append(information, controls);
      bagLines.append(line);
    }
    totals();
  };

  const showBag = () => {
    if (!bag.open) bag.showModal();
  };

  openBag.addEventListener("click", showBag);

  checkout.addEventListener("click", async () => {
    if (checkingOut || !contents.size) return;
    checkingOut = true;
    checkout.disabled = true;
    bagLines.inert = true;
    bagStatus.textContent = "Opening Shopify checkout…";
    checkoutFallback.hidden = true;
    try {
      const result = await request<{ cartCreate: { cart: { checkoutUrl: string } | null; userErrors: { message: string }[] } }>(
        `mutation($input: CartInput!) {
          cartCreate(input: $input) { cart { checkoutUrl } userErrors { message } }
        }`,
        { input: { lines: [...contents].map(([merchandiseId, quantity]) => ({ merchandiseId, quantity })) } },
      );
      if (result.cartCreate.userErrors.length) throw new Error(result.cartCreate.userErrors[0].message);
      if (!result.cartCreate.cart) throw new Error("Checkout could not be created.");
      const url = new URL(result.cartCreate.cart.checkoutUrl);
      if (url.protocol !== "https:" || !["divinecollide.com", "t0aind-wn.myshopify.com", "checkout.shopify.com"].includes(url.hostname)) {
        throw new Error("Checkout could not be verified.");
      }
      window.location.assign(url.href);
    } catch (error) {
      bagStatus.textContent = error instanceof Error ? error.message : "Checkout is temporarily unavailable. Please try again.";
      checkoutFallback.hidden = false;
      checkingOut = false;
      checkout.disabled = false;
      bagLines.inert = false;
    }
  });

  // Keep the product links available until the public API returns current variants.
  status.textContent = "Loading live sizes and availability…";
  const cover = document.querySelector<HTMLImageElement>(".shop-featured img");
  const visibleCover = cover ? cover.decode().catch(() => {}) : Promise.resolve();
  void visibleCover.then(loadCatalog).then((result) => {
    const live = new Map(result.map((product) => [product.handle, product]));
    const inventory = document.querySelector<HTMLElement>(".shop-inventory");
    const sample = inventory?.querySelector<HTMLElement>(".shop-product:not(.shop-featured)");
    if (inventory && sample) {
      for (const product of result) {
        if (!/^[a-z0-9][a-z0-9-]*$/.test(product.handle) || document.getElementById(product.handle)) continue;
        const card = sample.cloneNode(true) as HTMLElement;
        const title = card.querySelector("h2");
        const photo = card.querySelector<HTMLImageElement>("img");
        const option = card.querySelector<HTMLSelectElement>("select");
        const link = card.querySelector<HTMLAnchorElement>("[data-shop-fallback]");
        if (!title || !photo || !option || !link) continue;
        card.id = product.handle;
        card.dataset.shopProduct = product.handle;
        title.textContent = product.title;
        const source = product.featuredImage && shopImage(product.featuredImage.url);
        if (source) {
          photo.src = source.href;
          photo.alt = product.featuredImage?.altText || product.title;
          photo.width = product.featuredImage?.width ?? 720;
          photo.height = product.featuredImage?.height ?? 720;
        } else photo.remove();
        option.setAttribute("aria-label", `Options for ${product.title}`);
        link.href = `https://divinecollide.com/products/${product.handle}`;
        inventory.append(card);
      }
    }
    let connected = 0;
    document.querySelectorAll<HTMLElement>("[data-shop-product]").forEach((card) => {
      const product = live.get(card.dataset.shopProduct ?? "");
      const title = card.querySelector("h2");
      const name = card.classList.contains("shop-featured") ? title?.textContent : product?.title;
      const form = card.querySelector<HTMLFormElement>("[data-shop-form]");
      const select = form?.querySelector<HTMLSelectElement>("select");
      const label = form?.querySelector<HTMLElement>("[data-variant-label]");
      const button = form?.querySelector<HTMLButtonElement>("button");
      const price = card.querySelector<HTMLElement>("[data-shop-price]");
      const image = card.querySelector<HTMLImageElement>("img");
      const fallback = card.querySelector<HTMLAnchorElement>("[data-shop-fallback]");
      if (!product) {
        if (card.classList.contains("shop-featured")) {
          if (price) price.textContent = "Currently unavailable";
          if (fallback) fallback.hidden = true;
        } else card.remove();
        return;
      }
      if (!title || !name || !form || !select || !label || !button || !price || !fallback) return;
      title.textContent = name;
      select.setAttribute("aria-label", `Options for ${name}`);

      const available = product.variants.nodes.filter((variant) => variant.availableForSale);
      if (!available.length) {
        price.textContent = "Currently unavailable";
        fallback.textContent = "View availability on Shopify";
        return;
      }
      available.forEach((variant) => items.set(variant.id, { name, variant }));
      for (const variant of available) {
        const option = document.createElement("option");
        option.value = variant.id;
        option.textContent = variant.title === "Default Title" ? "Signed paperback" : variant.title;
        select.append(option);
      }
      label.hidden = available.length === 1 && available[0].title === "Default Title";

      const updateVariant = (showImage: boolean) => {
        const variant = items.get(select.value)?.variant;
        if (!variant) return;
        price.textContent = formatMoney(Number(variant.price.amount), variant.price.currencyCode);
        if (showImage && image && variant.image?.url) {
          const url = shopImage(variant.image.url);
          if (url) {
            image.src = url.href;
            image.alt = variant.image.altText ?? `${name} ${variant.title}`;
          }
        }
      };
      select.addEventListener("change", () => updateVariant(true));
      updateVariant(false);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const id = select.value;
        if (checkingOut || !items.has(id)) return;
        contents.set(id, Math.min(99, (contents.get(id) ?? 0) + 1));
        persist();
        render();
        bagStatus.textContent = "Added to your bag.";
        showBag();
      });
      form.hidden = false;
      fallback.hidden = !product.variants.pageInfo.hasNextPage;
      connected++;
    });

    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) {
        for (const entry of saved as BagLine[]) {
          if (entry && items.has(entry.id) && Number.isInteger(entry.quantity) && entry.quantity >= 1 && entry.quantity <= 99) {
            contents.set(entry.id, entry.quantity);
          }
        }
      }
    } catch { /* A corrupt or unavailable saved bag starts empty. */ }
    render();
    openBag.hidden = connected === 0;
    status.textContent = connected > 0 ? "" : "Live shopping is unavailable. The official product links remain available.";
  }).catch(() => {
    status.textContent = "Live choices could not load. Visit the official product pages for current prices and options.";
  });
}
