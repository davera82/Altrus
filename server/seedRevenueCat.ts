import { getUncachableRevenueCatClient } from "./revenueCatClient";
import {
  listProjects,
  createProject,
  listApps,
  createApp,
  listAppPublicApiKeys,
  listProducts,
  createProduct,
  listEntitlements,
  createEntitlement,
  attachProductsToEntitlement,
  listOfferings,
  createOffering,
  updateOffering,
  listPackages,
  createPackages,
  attachProductsToPackage,
  type App,
  type Product,
  type Project,
  type Entitlement,
  type Offering,
  type Package,
  type CreateProductData,
} from "replit-revenuecat-v2";

const PROJECT_NAME = "Altrus";

const PRODUCTS = [
  {
    identifier: "altrus_plus_monthly",
    playStoreIdentifier: "altrus_plus_monthly:monthly",
    displayName: "Altrus Plus Mensual",
    title: "Altrus Plus",
    duration: "P1M" as const,
    prices: [
      { amount_micros: 2990000, currency: "USD" },
      { amount_micros: 1990000, currency: "CLP" },
    ],
  },
  {
    identifier: "altrus_pro_monthly",
    playStoreIdentifier: "altrus_pro_monthly:monthly",
    displayName: "Altrus Pro Mensual",
    title: "Altrus Pro",
    duration: "P1M" as const,
    prices: [
      { amount_micros: 7990000, currency: "USD" },
      { amount_micros: 4990000, currency: "CLP" },
    ],
  },
];

const ENTITLEMENTS_CONFIG = [
  { identifier: "pro", displayName: "Altrus Pro Access" },
  { identifier: "asesor", displayName: "Altrus Asesor Access" },
];

const APP_STORE_BUNDLE_ID = "com.altrus";
const PLAY_STORE_PACKAGE_NAME = "com.altrus";

type TestStorePricesResponse = {
  object: string;
  prices: { amount_micros: number; currency: string }[];
};

async function seedRevenueCat() {
  const client = await getUncachableRevenueCatClient();

  let project: Project;
  const { data: existingProjects, error: listProjectsError } = await listProjects({
    client,
    query: { limit: 20 },
  });
  if (listProjectsError) throw new Error("Failed to list projects");

  const existingProject = existingProjects.items?.find((p) => p.name === PROJECT_NAME);
  if (existingProject) {
    console.log("Project already exists:", existingProject.id);
    project = existingProject;
  } else {
    const { data: newProject, error } = await createProject({
      client,
      body: { name: PROJECT_NAME },
    });
    if (error) throw new Error("Failed to create project");
    console.log("Created project:", newProject.id);
    project = newProject;
  }

  const { data: apps, error: listAppsError } = await listApps({
    client,
    path: { project_id: project.id },
    query: { limit: 20 },
  });
  if (listAppsError || !apps || apps.items.length === 0) throw new Error("No apps found");

  let testStoreApp: App | undefined = apps.items.find((a) => a.type === "test_store");
  let appStoreApp: App | undefined = apps.items.find((a) => a.type === "app_store");
  let playStoreApp: App | undefined = apps.items.find((a) => a.type === "play_store");

  if (!testStoreApp) throw new Error("No test store app found");
  console.log("Test Store app found:", testStoreApp.id);

  if (!appStoreApp) {
    const { data: newApp, error } = await createApp({
      client,
      path: { project_id: project.id },
      body: { name: "Altrus iOS", type: "app_store", app_store: { bundle_id: APP_STORE_BUNDLE_ID } },
    });
    if (error) throw new Error("Failed to create App Store app");
    appStoreApp = newApp;
    console.log("Created App Store app:", appStoreApp.id);
  } else {
    console.log("App Store app found:", appStoreApp.id);
  }

  if (!playStoreApp) {
    const { data: newApp, error } = await createApp({
      client,
      path: { project_id: project.id },
      body: { name: "Altrus Android", type: "play_store", play_store: { package_name: PLAY_STORE_PACKAGE_NAME } },
    });
    if (error) throw new Error("Failed to create Play Store app");
    playStoreApp = newApp;
    console.log("Created Play Store app:", playStoreApp.id);
  } else {
    console.log("Play Store app found:", playStoreApp.id);
  }

  const { data: existingProducts, error: listProductsError } = await listProducts({
    client,
    path: { project_id: project.id },
    query: { limit: 100 },
  });
  if (listProductsError) throw new Error("Failed to list products");

  const ensureProduct = async (
    targetApp: App,
    label: string,
    productIdentifier: string,
    displayName: string,
    title: string,
    duration: string,
    isTestStore: boolean,
  ): Promise<Product> => {
    const existing = existingProducts.items?.find(
      (p) => p.store_identifier === productIdentifier && p.app_id === targetApp.id,
    );
    if (existing) {
      console.log(`${label} product already exists:`, existing.id);
      return existing;
    }

    const body: CreateProductData["body"] = {
      store_identifier: productIdentifier,
      app_id: targetApp.id,
      type: "subscription",
      display_name: displayName,
    };
    if (isTestStore) {
      body.subscription = { duration: duration as any };
      body.title = title;
    }

    const { data: created, error } = await createProduct({
      client,
      path: { project_id: project.id },
      body,
    });
    if (error) throw new Error(`Failed to create ${label} product`);
    console.log(`Created ${label} product:`, created.id);
    return created;
  };

  const allProducts: { plus: Product[]; pro: Product[] } = { plus: [], pro: [] };

  for (const prod of PRODUCTS) {
    const tier = prod.identifier.includes("asesor") ? "asesor" : "pro";

    const testProd = await ensureProduct(testStoreApp, `Test Store ${prod.displayName}`, prod.identifier, prod.displayName, prod.title, prod.duration, true);
    const appStoreProd = await ensureProduct(appStoreApp!, `App Store ${prod.displayName}`, prod.identifier, prod.displayName, prod.title, prod.duration, false);
    const playStoreProd = await ensureProduct(playStoreApp!, `Play Store ${prod.displayName}`, prod.playStoreIdentifier, prod.displayName, prod.title, prod.duration, false);

    allProducts[tier].push(testProd, appStoreProd, playStoreProd);

    console.log(`Adding test store prices for ${prod.displayName}...`);
    const { error: priceError } = await client.post<TestStorePricesResponse>({
      url: "/projects/{project_id}/products/{product_id}/test_store_prices",
      path: { project_id: project.id, product_id: testProd.id },
      body: { prices: prod.prices },
    });
    if (priceError) {
      if (typeof priceError === "object" && "type" in priceError && priceError["type"] === "resource_already_exists") {
        console.log("Test store prices already exist");
      } else {
        console.warn("Failed to add test store prices:", priceError);
      }
    } else {
      console.log("Added test store prices");
    }
  }

  const entitlements: Record<string, Entitlement> = {};
  const { data: existingEntitlements, error: listEntitlementsError } = await listEntitlements({
    client,
    path: { project_id: project.id },
    query: { limit: 20 },
  });
  if (listEntitlementsError) throw new Error("Failed to list entitlements");

  for (const entConf of ENTITLEMENTS_CONFIG) {
    const existing = existingEntitlements.items?.find((e) => e.lookup_key === entConf.identifier);
    if (existing) {
      console.log(`Entitlement '${entConf.identifier}' already exists:`, existing.id);
      entitlements[entConf.identifier] = existing;
    } else {
      const { data: newEnt, error } = await createEntitlement({
        client,
        path: { project_id: project.id },
        body: { lookup_key: entConf.identifier, display_name: entConf.displayName },
      });
      if (error) throw new Error(`Failed to create entitlement '${entConf.identifier}'`);
      console.log(`Created entitlement '${entConf.identifier}':`, newEnt.id);
      entitlements[entConf.identifier] = newEnt;
    }
  }

  const { error: attachPlusErr } = await attachProductsToEntitlement({
    client,
    path: { project_id: project.id, entitlement_id: entitlements.plus.id },
    body: { product_ids: allProducts.plus.map((p) => p.id) },
  });
  if (attachPlusErr && attachPlusErr.type !== "unprocessable_entity_error") {
    throw new Error("Failed to attach products to plus entitlement");
  }
  console.log("Attached products to 'plus' entitlement");

  const allProProducts = [...allProducts.pro, ...allProducts.plus];
  const { error: attachProErr } = await attachProductsToEntitlement({
    client,
    path: { project_id: project.id, entitlement_id: entitlements.pro.id },
    body: { product_ids: allProProducts.map((p) => p.id) },
  });
  if (attachProErr && attachProErr.type !== "unprocessable_entity_error") {
    throw new Error("Failed to attach products to pro entitlement");
  }
  console.log("Attached products to 'pro' entitlement");

  let offering: Offering | undefined;
  const { data: existingOfferings, error: listOfferingsError } = await listOfferings({
    client,
    path: { project_id: project.id },
    query: { limit: 20 },
  });
  if (listOfferingsError) throw new Error("Failed to list offerings");

  const existingOffering = existingOfferings.items?.find((o) => o.lookup_key === "default");
  if (existingOffering) {
    console.log("Offering already exists:", existingOffering.id);
    offering = existingOffering;
  } else {
    const { data: newOffering, error } = await createOffering({
      client,
      path: { project_id: project.id },
      body: { lookup_key: "default", display_name: "Altrus Plans" },
    });
    if (error) throw new Error("Failed to create offering");
    console.log("Created offering:", newOffering.id);
    offering = newOffering;
  }

  if (!offering.is_current) {
    await updateOffering({
      client,
      path: { project_id: project.id, offering_id: offering.id },
      body: { is_current: true },
    });
    console.log("Set offering as current");
  }

  const { data: existingPackages, error: listPackagesError } = await listPackages({
    client,
    path: { project_id: project.id, offering_id: offering.id },
    query: { limit: 20 },
  });
  if (listPackagesError) throw new Error("Failed to list packages");

  const packageConfigs = [
    { lookupKey: "altrus_plus", displayName: "Altrus Plus", products: allProducts.plus },
    { lookupKey: "altrus_pro", displayName: "Altrus Pro", products: allProducts.pro },
  ];

  for (const pkgConf of packageConfigs) {
    let pkg: Package | undefined = existingPackages.items?.find((p) => p.lookup_key === pkgConf.lookupKey);
    if (pkg) {
      console.log(`Package '${pkgConf.lookupKey}' already exists:`, pkg.id);
    } else {
      const { data: newPkg, error } = await createPackages({
        client,
        path: { project_id: project.id, offering_id: offering.id },
        body: { lookup_key: pkgConf.lookupKey, display_name: pkgConf.displayName },
      });
      if (error) throw new Error(`Failed to create package '${pkgConf.lookupKey}'`);
      console.log(`Created package '${pkgConf.lookupKey}':`, newPkg.id);
      pkg = newPkg;
    }

    const { error: attachErr } = await attachProductsToPackage({
      client,
      path: { project_id: project.id, package_id: pkg.id },
      body: {
        products: pkgConf.products.map((p) => ({ product_id: p.id, eligibility_criteria: "all" as const })),
      },
    });
    if (attachErr) {
      if (attachErr.type === "unprocessable_entity_error") {
        console.log(`Products already attached to '${pkgConf.lookupKey}' package`);
      } else {
        console.warn(`Failed to attach products to '${pkgConf.lookupKey}':`, attachErr);
      }
    } else {
      console.log(`Attached products to '${pkgConf.lookupKey}' package`);
    }
  }

  const getKeys = async (app: App, label: string) => {
    const { data, error } = await listAppPublicApiKeys({
      client,
      path: { project_id: project.id, app_id: app.id },
    });
    if (error) throw new Error(`Failed to list API keys for ${label}`);
    return data?.items.map((item) => item.key).join(", ") ?? "N/A";
  };

  const testKeys = await getKeys(testStoreApp, "Test Store");
  const appStoreKeys = await getKeys(appStoreApp!, "App Store");
  const playStoreKeys = await getKeys(playStoreApp!, "Play Store");

  console.log("\n====================");
  console.log("RevenueCat setup complete!");
  console.log("====================");
  console.log("Project ID:", project.id);
  console.log("Test Store App ID:", testStoreApp.id);
  console.log("App Store App ID:", appStoreApp!.id);
  console.log("Play Store App ID:", playStoreApp!.id);
  console.log("\nEntitlements:");
  console.log("  plus:", entitlements.plus.id);
  console.log("  pro:", entitlements.pro.id);
  console.log("\nPublic API Keys:");
  console.log("  Test Store:", testKeys);
  console.log("  App Store:", appStoreKeys);
  console.log("  Play Store:", playStoreKeys);
  console.log("\nSet these environment variables:");
  console.log(`  EXPO_PUBLIC_REVENUECAT_TEST_API_KEY=${testKeys}`);
  console.log(`  EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=${appStoreKeys}`);
  console.log(`  EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=${playStoreKeys}`);
  console.log(`  REVENUECAT_PROJECT_ID=${project.id}`);
  console.log(`  REVENUECAT_TEST_STORE_APP_ID=${testStoreApp.id}`);
  console.log(`  REVENUECAT_APPLE_APP_STORE_APP_ID=${appStoreApp!.id}`);
  console.log(`  REVENUECAT_GOOGLE_PLAY_STORE_APP_ID=${playStoreApp!.id}`);
  console.log("====================\n");
}

seedRevenueCat().catch(console.error);
