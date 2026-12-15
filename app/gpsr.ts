// Shared GPSR field definitions + metafield helpers.
//
// GPSR details live on each product as metafields in the "gpsr"
// namespace. The theme block renders them straight from Liquid
// (product.metafields.gpsr.*), so the storefront never calls this
// server and keeps showing the info even if the app is down. The
// metafields are also visible/editable in the Shopify admin product
// page — no lock-in.
//
// Field list follows Article 19 of Regulation (EU) 2023/988 (GPSR):
// (a) manufacturer name + postal + electronic address,
// (b) EU responsible person name + postal + electronic address
//     (when the manufacturer is not established in the EU),
// (c) product identification (type/model/batch/serial — the product
//     picture is already on the product page),
// (d) warnings and safety information.

export const GPSR_NAMESPACE = "gpsr";

export type GpsrFieldKey =
  | "manufacturer_name"
  | "manufacturer_address"
  | "manufacturer_email"
  | "responsible_name"
  | "responsible_address"
  | "responsible_email"
  | "warnings"
  | "identifiers";

export type GpsrValues = Record<GpsrFieldKey, string>;

export const EMPTY_GPSR: GpsrValues = {
  manufacturer_name: "",
  manufacturer_address: "",
  manufacturer_email: "",
  responsible_name: "",
  responsible_address: "",
  responsible_email: "",
  warnings: "",
  identifiers: "",
};

const FIELD_TYPES: Record<GpsrFieldKey, string> = {
  manufacturer_name: "single_line_text_field",
  manufacturer_address: "multi_line_text_field",
  manufacturer_email: "single_line_text_field",
  responsible_name: "single_line_text_field",
  responsible_address: "multi_line_text_field",
  responsible_email: "single_line_text_field",
  warnings: "multi_line_text_field",
  identifiers: "multi_line_text_field",
};

export const GPSR_KEYS = Object.keys(FIELD_TYPES) as GpsrFieldKey[];

// Fields that come from the shop-wide defaults. Identifiers are
// per-product only (model/batch/serial differ per product).
export const DEFAULT_KEYS: GpsrFieldKey[] = GPSR_KEYS.filter(
  (key) => key !== "identifiers",
);

export function metafieldFragment() {
  return GPSR_KEYS.map(
    (key) => `${key}: metafield(namespace: "${GPSR_NAMESPACE}", key: "${key}") { value }`,
  ).join("\n        ");
}

export function valuesFromNode(node: any): GpsrValues {
  const values = { ...EMPTY_GPSR };
  for (const key of GPSR_KEYS) {
    values[key] = node?.[key]?.value ?? "";
  }
  return values;
}

// Completeness for the admin status badges. GPSR needs manufacturer
// details, warnings, and (for non-EU manufacturers) a responsible
// person — the app cannot know where the manufacturer is established,
// so "complete" requires all three blocks and the UI explains that the
// responsible person block can be left empty only when the manufacturer
// itself is established in the EU.
export function gpsrStatus(values: GpsrValues): "complete" | "partial" | "missing" {
  const hasManufacturer = Boolean(
    values.manufacturer_name.trim() && values.manufacturer_address.trim(),
  );
  const hasResponsible = Boolean(
    values.responsible_name.trim() && values.responsible_address.trim(),
  );
  const hasWarnings = Boolean(values.warnings.trim());
  if (hasManufacturer && hasResponsible && hasWarnings) return "complete";
  if (
    hasManufacturer ||
    hasResponsible ||
    hasWarnings ||
    values.manufacturer_email.trim() ||
    values.responsible_email.trim() ||
    values.identifiers.trim()
  ) {
    return "partial";
  }
  return "missing";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateValues(values: Partial<GpsrValues>): string | null {
  for (const key of ["manufacturer_email", "responsible_email"] as const) {
    const email = values[key]?.trim();
    if (email && !EMAIL_RE.test(email)) {
      return `Please enter a valid email address for the ${
        key === "manufacturer_email" ? "manufacturer" : "EU responsible person"
      }, or leave it empty.`;
    }
  }
  for (const key of GPSR_KEYS) {
    if ((values[key] ?? "").length > 2000) {
      return "One of the fields is too long (2,000 characters maximum per field).";
    }
  }
  return null;
}

type AdminGraphql = (
  query: string,
  options?: { variables?: Record<string, unknown> },
) => Promise<Response>;

const METAFIELDS_SET = `#graphql
  mutation GpsrMetafieldsSet($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors { field message }
    }
  }`;

const METAFIELDS_DELETE = `#graphql
  mutation GpsrMetafieldsDelete($metafields: [MetafieldIdentifierInput!]!) {
    metafieldsDelete(metafields: $metafields) {
      userErrors { field message }
    }
  }`;

function userErrorMessage(gql: any, root: string): string | null {
  const errors = gql?.data?.[root]?.userErrors ?? gql?.errors;
  if (errors?.length) {
    return errors.map((e: any) => e.message).join("; ");
  }
  return null;
}

// Write the given field values to one product. Empty values delete the
// metafield, so clearing a field in the admin really removes it from
// the storefront instead of leaving a blank block behind.
export async function saveProductGpsr(
  admin: { graphql: AdminGraphql },
  productId: string,
  values: Partial<GpsrValues>,
): Promise<string | null> {
  const toSet = GPSR_KEYS.filter(
    (key) => key in values && values[key]?.trim(),
  ).map((key) => ({
    ownerId: productId,
    namespace: GPSR_NAMESPACE,
    key,
    type: FIELD_TYPES[key],
    value: values[key]!.trim(),
  }));
  const toDelete = GPSR_KEYS.filter(
    (key) => key in values && !values[key]?.trim(),
  ).map((key) => ({ ownerId: productId, namespace: GPSR_NAMESPACE, key }));

  if (toSet.length) {
    const response = await admin.graphql(METAFIELDS_SET, {
      variables: { metafields: toSet },
    });
    const error = userErrorMessage(await response.json(), "metafieldsSet");
    if (error) return error;
  }
  if (toDelete.length) {
    const response = await admin.graphql(METAFIELDS_DELETE, {
      variables: { metafields: toDelete },
    });
    const error = userErrorMessage(await response.json(), "metafieldsDelete");
    if (error) return error;
  }
  return null;
}

// Bulk-write metafield inputs in batches of 25 (the metafieldsSet
// limit). Returns an error message or null.
export async function bulkSetMetafields(
  admin: { graphql: AdminGraphql },
  inputs: Array<{
    ownerId: string;
    namespace: string;
    key: string;
    type: string;
    value: string;
  }>,
): Promise<string | null> {
  for (let i = 0; i < inputs.length; i += 25) {
    const response = await admin.graphql(METAFIELDS_SET, {
      variables: { metafields: inputs.slice(i, i + 25) },
    });
    const error = userErrorMessage(await response.json(), "metafieldsSet");
    if (error) return error;
  }
  return null;
}

export function metafieldInput(
  productId: string,
  key: GpsrFieldKey,
  value: string,
) {
  return {
    ownerId: productId,
    namespace: GPSR_NAMESPACE,
    key,
    type: FIELD_TYPES[key],
    value: value.trim(),
  };
}
