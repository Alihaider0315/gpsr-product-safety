import type { ActionFunctionArgs, LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Form, useActionData, useLoaderData, useNavigation } from "@remix-run/react";
import {
  Page,
  Layout,
  Card,
  BlockStack,
  Text,
  TextField,
  Button,
  Banner,
  Checkbox,
  InlineStack,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { useRef, useState } from "react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  DEFAULT_KEYS,
  bulkSetMetafields,
  metafieldFragment,
  metafieldInput,
  validateValues,
  valuesFromNode,
  type GpsrFieldKey,
  type GpsrValues,
} from "../gpsr";

// Map settings columns to metafield keys.
const SETTINGS_TO_KEY: Record<string, GpsrFieldKey> = {
  manufacturerName: "manufacturer_name",
  manufacturerAddress: "manufacturer_address",
  manufacturerEmail: "manufacturer_email",
  responsibleName: "responsible_name",
  responsibleAddress: "responsible_address",
  responsibleEmail: "responsible_email",
  defaultWarnings: "warnings",
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const settings = await prisma.gpsrSettings.findUnique({
    where: { shop: session.shop },
  });
  return json({
    settings: {
      manufacturerName: settings?.manufacturerName ?? "",
      manufacturerAddress: settings?.manufacturerAddress ?? "",
      manufacturerEmail: settings?.manufacturerEmail ?? "",
      responsibleName: settings?.responsibleName ?? "",
      responsibleAddress: settings?.responsibleAddress ?? "",
      responsibleEmail: settings?.responsibleEmail ?? "",
      defaultWarnings: settings?.defaultWarnings ?? "",
    },
  });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "save");

  const data: Record<string, string> = {};
  for (const column of Object.keys(SETTINGS_TO_KEY)) {
    data[column] = String(form.get(column) || "").trim();
  }

  const asValues: Partial<GpsrValues> = {};
  for (const [column, key] of Object.entries(SETTINGS_TO_KEY)) {
    asValues[key] = data[column];
  }
  const invalid = validateValues(asValues);
  if (invalid) return json({ ok: false, message: invalid }, { status: 400 });

  await prisma.gpsrSettings.upsert({
    where: { shop: session.shop },
    create: { shop: session.shop, ...data },
    update: data,
  });

  if (intent === "save") {
    return json({
      ok: true,
      message:
        "Default details saved. Use “Apply defaults to products” to write them onto your products.",
    });
  }

  // intent === "apply": write defaults onto products as metafields.
  const overwrite = form.get("overwrite") === "on";
  const defaults = DEFAULT_KEYS.filter((key) => asValues[key]?.trim());
  if (!defaults.length) {
    return json(
      {
        ok: false,
        message: "Fill in at least one default field before applying.",
      },
      { status: 400 },
    );
  }

  const inputs: ReturnType<typeof metafieldInput>[] = [];
  let productsSeen = 0;
  let cursor: string | null = null;
  // Cap the scan at 1,000 products per apply so the request stays fast;
  // the merchant can run it again (fill-empty mode skips finished ones).
  for (let page = 0; page < 4; page += 1) {
    const response = await admin.graphql(
      `#graphql
      query GpsrApplyScan($cursor: String) {
        products(first: 250, after: $cursor) {
          nodes {
            id
            ${metafieldFragment()}
          }
          pageInfo { hasNextPage endCursor }
        }
      }`,
      { variables: { cursor } },
    );
    const gql: any = await response.json();
    if (gql?.errors?.length) {
      return json(
        { ok: false, message: gql.errors.map((e: any) => e.message).join("; ") },
        { status: 502 },
      );
    }
    const nodes = gql?.data?.products?.nodes ?? [];
    for (const node of nodes) {
      productsSeen += 1;
      const existing = valuesFromNode(node);
      for (const key of defaults) {
        if (overwrite || !existing[key].trim()) {
          inputs.push(metafieldInput(node.id, key, asValues[key]!));
        }
      }
    }
    const pageInfo = gql?.data?.products?.pageInfo;
    if (!pageInfo?.hasNextPage) break;
    cursor = pageInfo.endCursor;
  }

  const error = await bulkSetMetafields(admin, inputs);
  if (error) return json({ ok: false, message: error }, { status: 502 });

  return json({
    ok: true,
    message: `Defaults applied: ${inputs.length} field${inputs.length === 1 ? "" : "s"} written across ${productsSeen} product${productsSeen === 1 ? "" : "s"}${overwrite ? " (overwrite mode)" : " (empty fields only)"}. Add the GPSR Product Safety block in the theme editor to show them.`,
  });
};

export default function Settings() {
  const { settings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const [overwrite, setOverwrite] = useState(false);
  const intentRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(settings);
  const set = (column: string) => (value: string) =>
    setForm((prev) => ({ ...prev, [column]: value }));

  return (
    <Page>
      <TitleBar title="Default GPSR details" />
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
                <Card>
                  <BlockStack gap="400">
                    <BlockStack gap="100">
                      <Text as="h2" variant="headingMd">
                        Manufacturer
                      </Text>
                      <Text as="p" variant="bodySm" tone="subdued">
                        GPSR Article 19(a): name (or registered trade name /
                        trademark) plus postal and electronic address.
                      </Text>
                    </BlockStack>
                    <TextField
                      label="Manufacturer name"
                      name="manufacturerName"
                      value={form.manufacturerName}
                      onChange={set("manufacturerName")}
                      autoComplete="organization"
                    />
                    <TextField
                      label="Manufacturer postal address"
                      name="manufacturerAddress"
                      value={form.manufacturerAddress}
                      onChange={set("manufacturerAddress")}
                      multiline={3}
                      autoComplete="street-address"
                    />
                    <TextField
                      label="Manufacturer email"
                      name="manufacturerEmail"
                      type="email"
                      value={form.manufacturerEmail}
                      onChange={set("manufacturerEmail")}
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
                        GPSR Article 19(b): required when the manufacturer is
                        not established in the EU — the EU importer, an
                        authorised representative appointed in writing, or an
                        EU fulfilment provider. If the manufacturer itself is
                        established in the EU, you may leave this empty.
                      </Text>
                    </BlockStack>
                    <TextField
                      label="Responsible person name"
                      name="responsibleName"
                      value={form.responsibleName}
                      onChange={set("responsibleName")}
                      autoComplete="organization"
                    />
                    <TextField
                      label="Responsible person postal address"
                      name="responsibleAddress"
                      value={form.responsibleAddress}
                      onChange={set("responsibleAddress")}
                      multiline={3}
                      autoComplete="street-address"
                    />
                    <TextField
                      label="Responsible person email"
                      name="responsibleEmail"
                      type="email"
                      value={form.responsibleEmail}
                      onChange={set("responsibleEmail")}
                      autoComplete="email"
                    />
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="400">
                    <BlockStack gap="100">
                      <Text as="h2" variant="headingMd">
                        Default safety warnings
                      </Text>
                      <Text as="p" variant="bodySm" tone="subdued">
                        GPSR Article 19(d): warnings and safety information,
                        in a language consumers in each EU country you sell
                        to can easily understand. One warning per line.
                        Products with their own warnings keep theirs unless
                        you overwrite.
                      </Text>
                    </BlockStack>
                    <TextField
                      label="Safety warnings"
                      name="defaultWarnings"
                      value={form.defaultWarnings}
                      onChange={set("defaultWarnings")}
                      multiline={5}
                      autoComplete="off"
                      placeholder={
                        "Warning: Choking hazard — small parts. Not suitable for children under 3 years."
                      }
                    />
                  </BlockStack>
                </Card>
                <Card>
                  <BlockStack gap="400">
                    <Text as="h2" variant="headingMd">
                      Apply to products
                    </Text>
                    <Text as="p" variant="bodyMd">
                      Writes these defaults onto your products as metafields
                      (up to 1,000 products per run). By default only empty
                      fields are filled, so per-product overrides are kept.
                    </Text>
                    <Checkbox
                      label="Overwrite existing product details with these defaults"
                      name="overwrite"
                      checked={overwrite}
                      onChange={setOverwrite}
                    />
                    <input type="hidden" name="intent" value="save" ref={intentRef} />
                    <InlineStack gap="300">
                      <Button
                        variant="primary"
                        submit
                        loading={busy}
                        onClick={() => {
                          if (intentRef.current) intentRef.current.value = "apply";
                        }}
                      >
                        Apply defaults to products
                      </Button>
                      <Button
                        submit
                        loading={busy}
                        onClick={() => {
                          if (intentRef.current) intentRef.current.value = "save";
                        }}
                      >
                        Save defaults only
                      </Button>
                    </InlineStack>
                  </BlockStack>
                </Card>
              </BlockStack>
            </Form>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
