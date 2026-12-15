import type { LoaderFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  Page,
  Layout,
  Text,
  Card,
  Button,
  BlockStack,
  List,
  InlineStack,
  Badge,
  Banner,
} from "@shopify/polaris";
import { TitleBar } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import {
  gpsrStatus,
  metafieldFragment,
  valuesFromNode,
} from "../gpsr";

const SCAN_QUERY = `#graphql
  query GpsrScan {
    products(first: 250) {
      nodes {
        id
        ${metafieldFragment()}
      }
      pageInfo { hasNextPage }
    }
  }`;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);

  const settings = await prisma.gpsrSettings.findUnique({
    where: { shop: session.shop },
  });
  const defaultsReady = Boolean(
    settings?.manufacturerName.trim() && settings?.manufacturerAddress.trim(),
  );

  let scanned = 0;
  let complete = 0;
  let partial = 0;
  let missing = 0;
  let hasMore = false;
  try {
    const response = await admin.graphql(SCAN_QUERY);
    const gql: any = await response.json();
    const nodes = gql?.data?.products?.nodes ?? [];
    hasMore = Boolean(gql?.data?.products?.pageInfo?.hasNextPage);
    for (const node of nodes) {
      scanned += 1;
      const status = gpsrStatus(valuesFromNode(node));
      if (status === "complete") complete += 1;
      else if (status === "partial") partial += 1;
      else missing += 1;
    }
  } catch {
    // Stats are best-effort; the settings/products pages still work.
  }

  return json({ defaultsReady, scanned, complete, partial, missing, hasMore });
};

export default function Index() {
  const { defaultsReady, scanned, complete, partial, missing, hasMore } =
    useLoaderData<typeof loader>();

  return (
    <Page>
      <TitleBar title="GPSR Product Safety" />
      <BlockStack gap="500">
        <Layout>
          <Layout.Section>
            <BlockStack gap="400">
              {!defaultsReady && (
                <Banner tone="warning" title="Start with your default details">
                  <Text as="p" variant="bodyMd">
                    Enter your manufacturer details (and your EU responsible
                    person, if the manufacturer is outside the EU) once on
                    the Default details page, then apply them to your
                    products in one click.
                  </Text>
                </Banner>
              )}
              <Card>
                <BlockStack gap="400">
                  <BlockStack gap="200">
                    <Text as="h2" variant="headingMd">
                      Show the GPSR safety info EU law requires on every
                      product page
                    </Text>
                    <Text variant="bodyMd" as="p">
                      Since 13 December 2024, the EU General Product Safety
                      Regulation (Regulation (EU) 2023/988) requires every
                      online product offer sold to EU consumers to clearly
                      show the manufacturer&apos;s name and postal + email
                      address, the EU responsible person (when the
                      manufacturer is outside the EU), product identifiers,
                      and safety warnings. This app puts that block on your
                      product pages — no theme code edits.
                    </Text>
                    <Text variant="bodyMd" as="p">
                      <b>Free and unlimited.</b> Other GPSR apps cap their
                      free plans at 10–50 products. Here there are no caps:
                      unlimited products, per-product overrides, and the
                      details are stored as standard product metafields you
                      can also see and edit in the Shopify admin.
                    </Text>
                  </BlockStack>
                  <BlockStack gap="200">
                    <Text as="h3" variant="headingMd">
                      Quick start
                    </Text>
                    <List type="number">
                      <List.Item>
                        Open Default details and enter your manufacturer, EU
                        responsible person and default safety warnings.
                      </List.Item>
                      <List.Item>
                        Click &quot;Apply defaults to products&quot; — the
                        details are written to every product (empty fields
                        only, unless you choose overwrite).
                      </List.Item>
                      <List.Item>
                        Open Products to fix any product that needs different
                        details or its own identifiers (model, batch, serial).
                      </List.Item>
                      <List.Item>
                        In the theme editor, add the GPSR Product Safety block
                        to your product template and style it to match your
                        store.
                      </List.Item>
                    </List>
                  </BlockStack>
                  <InlineStack gap="300">
                    <Button variant="primary" url="/app/settings">
                      Default details
                    </Button>
                    <Button url="/app/products">Products</Button>
                  </InlineStack>
                </BlockStack>
              </Card>
              <Card>
                <BlockStack gap="300">
                  <Text as="h3" variant="headingMd">
                    Product coverage
                    {hasMore ? ` (first ${scanned} products)` : ""}
                  </Text>
                  <InlineStack gap="300" wrap>
                    <Badge tone="success">{`${complete} complete`}</Badge>
                    <Badge tone="attention">{`${partial} partial`}</Badge>
                    <Badge tone={missing > 0 ? "critical" : undefined}>
                      {`${missing} missing`}
                    </Badge>
                  </InlineStack>
                  <Text as="p" variant="bodySm" tone="subdued">
                    &quot;Complete&quot; means manufacturer, EU responsible
                    person and warnings are all filled in. If your
                    manufacturer is established inside the EU, the responsible
                    person block may not be required — see the note on the
                    Default details page. This app helps you display the
                    information; it is not legal advice, and you remain
                    responsible for checking your obligations.
                  </Text>
                </BlockStack>
              </Card>
            </BlockStack>
          </Layout.Section>
        </Layout>
      </BlockStack>
    </Page>
  );
}
