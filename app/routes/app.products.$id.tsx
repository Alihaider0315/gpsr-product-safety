import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
} from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  Text,
  TextField,
  Button,
  Banner,
  Badge,
  InlineStack,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { useState } from "react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  GPSR_KEYS,
  gpsrStatus,
  metafieldFragment,
  saveProductGpsr,
  validateValues,
  valuesFromNode,
  type GpsrValues,
} from "../gpsr";

const PRODUCT_QUERY = `#graphql
  query GpsrProduct($id: ID!) {
    product(id: $id) {
      id
      title
      ${metafieldFragment()}
    }
  }`;

function productGid(id: string) {
  return id.startsWith("gid://") ? id : `gid://shopify/Product/${id}`;
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const response = await admin.graphql(PRODUCT_QUERY, {
    variables: { id: productGid(params.id ?? "") },
  });
  const gql: any = await response.json();
  const product = gql?.data?.product;
  if (!product) {
    throw new Response("Product not found", { status: 404 });
  }
  const settings = await prisma.gpsrSettings.findUnique({
    where: { shop: session.shop },
  });
  return json({
    title: product.title,
    values: valuesFromNode(product),
    defaults: {
      manufacturer_name: settings?.manufacturerName ?? "",
      manufacturer_address: settings?.manufacturerAddress ?? "",
      manufacturer_email: settings?.manufacturerEmail ?? "",
      responsible_name: settings?.responsibleName ?? "",
      responsible_address: settings?.responsibleAddress ?? "",
      responsible_email: settings?.responsibleEmail ?? "",
      warnings: settings?.defaultWarnings ?? "",
      identifiers: "",
    } as GpsrValues,
  });
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const values = {} as GpsrValues;
  for (const key of GPSR_KEYS) {
    values[key] = String(form.get(key) || "").trim();
  }
  const invalid = validateValues(values);
  if (invalid) return json({ ok: false, message: invalid }, { status: 400 });

  const error = await saveProductGpsr(admin, productGid(params.id ?? ""), values);
  if (error) return json({ ok: false, message: error }, { status: 502 });

  return json({
    ok: true,
    message:
      "GPSR details saved for this product. Empty fields were removed, so the storefront block only shows what is filled in.",
  });
};

const STATUS_BADGE = {
  complete: { tone: "success" as const, label: "Complete" },
  partial: { tone: "attention" as const, label: "Partial" },
  missing: { tone: "critical" as const, label: "Missing" },
};

export default function EditProduct() {
  const { title, values, defaults } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const [form, setForm] = useState<GpsrValues>(values);
  const set = (key: keyof GpsrValues) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const status = gpsrStatus(form);
  const hasDefaults = Object.values(defaults).some((v) => v.trim());

  const fillFromDefaults = () => {
    setForm((prev) => {
      const next = { ...prev };
      for (const key of GPSR_KEYS) {
        if (!next[key].trim() && defaults[key].trim()) {
          next[key] = defaults[key];
        }
      }
      return next;
    });
  };

  return (
    <Page backAction={{ content: "Products", url: "/app/products" }}>
      <TitleBar title={`GPSR details — ${title}`} />
      <BlockStack gap="500">
        {actionData && (
          <Banner tone={actionData.ok ? "success" : "critical"}>
            <Text as="p" variant="bodyMd">
              {actionData.message}
            </Text>
          </Banner>
        )}
        <Layout>
          <Layout.Section>
            <Form method="post">
              <BlockStack gap="400">
                <InlineStack gap="300" blockAlign="center">
                  <Badge tone={STATUS_BADGE[status].tone}>
                    {STATUS_BADGE[status].label}
                  </Badge>
                  {hasDefaults && (
                    <Button onClick={fillFromDefaults}>
                      Fill empty fields from defaults
                    </Button>
                  )}
                </InlineStack>
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Manufacturer
                    </Text>
                    <TextField
                      label="Manufacturer name"
                      name="manufacturer_name"
                      value={form.manufacturer_name}
                      onChange={set("manufacturer_name")}
                      autoComplete="organization"
                    />
                    <TextField
                      label="Manufacturer postal address"
                      name="manufacturer_address"
                      value={form.manufacturer_address}
                      onChange={set("manufacturer_address")}
                      multiline={3}
                      autoComplete="street-address"
                    />
                    <TextField
                      label="Manufacturer email"
                      name="manufacturer_email"
                      type="email"
                      value={form.manufacturer_email}
                      onChange={set("manufacturer_email")}
                      autoComplete="email"
                    />
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="400">
                    <BlockStack gap="100">
                      <Text as="h2" variant="headingMd">
                        EU responsible person
                      </Text>
                      <Text as="p" variant="bodySm" tone="subdued">
                        Required when the manufacturer is not established in
                        the EU. Leave empty only if the manufacturer itself is
                        established in the EU.
                      </Text>
                    </BlockStack>
                    <TextField
                      label="Responsible person name"
                      name="responsible_name"
                      value={form.responsible_name}
                      onChange={set("responsible_name")}
                      autoComplete="organization"
                    />
                    <TextField
                      label="Responsible person postal address"
                      name="responsible_address"
                      value={form.responsible_address}
                      onChange={set("responsible_address")}
                      multiline={3}
                      autoComplete="street-address"
                    />
                    <TextField
                      label="Responsible person email"
                      name="responsible_email"
                      type="email"
                      value={form.responsible_email}
                      onChange={set("responsible_email")}
                      autoComplete="email"
                    />
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Product identification &amp; safety warnings
                    </Text>
                    <TextField
                      label="Identifiers (type / model / batch / serial)"
                      name="identifiers"
                      value={form.identifiers}
                      onChange={set("identifiers")}
                      multiline={2}
                      autoComplete="off"
                      placeholder={"Model: X100\nBatch: 2026-11"}
                      helpText="GPSR Article 19(c). The product picture is already on the product page; add the type/model and any batch or serial identifier here."
                    />
                    <TextField
                      label="Safety warnings"
                      name="warnings"
                      value={form.warnings}
                      onChange={set("warnings")}
                      multiline={5}
                      autoComplete="off"
                      placeholder={
                        "Warning: Choking hazard — small parts. Not suitable for children under 3 years."
                      }
                      helpText="GPSR Article 19(d): in a language consumers in each EU country you sell to can easily understand. One warning per line."
                    />
                  </BlockStack>
                </Card>
                <InlineStack gap="300">
                  <Button variant="primary" submit loading={busy}>
                    Save GPSR details
                  </Button>
                  <Button url="/app/products">Back to products</Button>
                </InlineStack>
              </BlockStack>
            </Form>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
