import { installmentLease } from "../fixtures/installmentLease";
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const lease =
  "RESIDENTIAL LEASE AGREEMENT. Landlord: Test Homes LLC. Premises: 123 Test St, Columbus, OH 43201. This is a 2 bedroom apartment. Rent is $1200 per month for a 12 month lease. Security deposit is $1200. Tenant pays a utility fee of $40 per month. Landlord gives 24 hours notice before entry.";
function pdf(text: string): Buffer {
  const stream = `BT /F1 10 Tf 30 700 Td ${text
    .split("\n")
    .map((line) => `(${line.replace(/[()\\]/g, "\\$&")}) Tj 0 -12 Td`)
    .join(" ")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 3000 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(body));
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(body);
  body += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => String(n).padStart(10, "0") + " 00000 n ")
    .join(
      "\n",
    )}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body);
}

test("real PDF → edit terms → analysis → save → reopen → checklist → download → delete", async ({
  page,
}) => {
  await page.goto("/analyze/upload");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.getByLabel("Lease document", { exact: true }).setInputFiles({
    name: "actual-lease.pdf",
    mimeType: "application/pdf",
    buffer: pdf(lease),
  });
  await expect(page).toHaveURL(/analyze\/review/);
  await expect(page.getByLabel("Property address")).toHaveValue(/123 Test St/);
  await page.getByLabel("Monthly base rent").fill("1300");
  await page.getByLabel("Security deposit").fill("1500");
  await page.getByLabel("Lease term", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Confirm & analyze" }).click();
  await page.getByRole("button", { name: "See the overview" }).click();
  await page.getByRole("link", { name: "True cost", exact: true }).click();
  await expect(page.getByText("$1,340", { exact: true }).first()).toBeVisible();
  await page
    .getByRole("link", { name: "Overview", exact: true })
    .last()
    .click();
  await page
    .getByRole("button", {
      name: "What is the real monthly cost?",
      exact: true,
    })
    .click();
  await expect(page.getByText(/The base rent is \$1,300/)).toBeVisible();
  await page
    .getByRole("button", { name: "Save on this device", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Saved on this device.");
  await page
    .getByRole("button", { name: "Save to account", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Log in");
  await page.goto("/saved");
  await expect(
    page.getByRole("button", { name: "Open report", exact: true }),
  ).toHaveCount(1);
  await page.reload();
  await page.getByRole("button", { name: "Open report", exact: true }).click();
  await expect(
    page.getByText("123 Test St", { exact: false }).first(),
  ).toBeVisible();
  await page.goto("/checklist");
  const first = page.getByRole("checkbox").first();
  await first.check();
  await page.reload();
  await expect(first).toBeChecked();
  await page.getByRole("link", { name: "Download your report" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download report", exact: true })
    .click();
  const download = await downloadPromise;
  expect(await readFile((await download.path())!, "utf8")).toContain("$1,340");
  await page.goto("/saved");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Open report", exact: true }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("file picker, text upload, unsupported files, corrupt files and empty input recover", async ({
  page,
}) => {
  await page.goto("/analyze/upload");
  const picker = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Choose a file", exact: true })
    .click();
  await (
    await picker
  ).setFiles({
    name: "wrong.exe",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("test"),
  });
  await expect(page.locator('p[role="alert"]')).toContainText("PDF or .txt");
  await page.getByLabel("Lease document").setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("broken pdf"),
  });
  await expect(page.locator('p[role="alert"]')).toBeVisible();
  await expect(page.locator('p[role="alert"]')).not.toContainText(
    "Choose a PDF or .txt",
  );
  await page.getByLabel("Lease document").setInputFiles({
    name: "lease.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(lease),
  });
  await expect(page).toHaveURL(/review/);
  await page.goto("/analyze/paste");
  await page.getByRole("button", { name: "Review details" }).click();
  await expect(
    page
      .getByText("Paste at least a few sentences of the lease or listing.")
      .last(),
  ).toBeVisible();
});

test("preferences persist and listings, details and analyze use actual response data", async ({
  page,
}) => {
  await page.route("**/api/listings", (route) =>
    route.fulfill({
      json: {
        listings: [
          {
            id: "rentcast-1",
            address: "456 Real St, Columbus, OH",
            rent: 125000,
            bedrooms: 2,
            bathrooms: 1,
            distanceMiles: 0.5,
            description: "Water fee $25 per month.",
            source: "Test provider",
          },
        ],
      },
    }),
  );
  await page.goto("/preferences");
  await page
    .getByLabel("Maximum monthly rent ($)", { exact: true })
    .fill("1400");
  await page.getByLabel("Bedrooms", { exact: true }).selectOption("2");
  await page
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Saved on this device");
  await page.reload();
  await expect(
    page.getByLabel("Maximum monthly rent ($)", { exact: true }),
  ).toHaveValue("1400");
  await page.getByRole("link", { name: "See matching listings" }).click();
  await expect(
    page.getByText("456 Real St, Columbus, OH", { exact: true }),
  ).toBeVisible();
  await page.getByText("View listing details", { exact: true }).click();
  await expect(
    page.getByText("Water fee $25 per month.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Refresh listings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Analyze this listing", exact: true })
    .click();
  await expect(page).toHaveURL(/review/);
  await expect(page.getByLabel("Monthly base rent")).toHaveValue("$1,250");
});

test("two independently analyzed leases are compared and open the correct report", async ({
  page,
}) => {
  for (const [address, rent] of [
    ["123 Low St", "1100"],
    ["456 High St", "1600"],
  ]) {
    await page.goto("/analyze/paste");
    await page
      .getByLabel("Lease or listing text", { exact: true })
      .fill(lease.replace("123 Test St", address).replaceAll("1200", rent));
    await page.getByRole("button", { name: "Review details" }).click();
    await page.getByRole("button", { name: "Confirm & analyze" }).click();
    await page.getByRole("button", { name: "See the overview" }).click();
    await page
      .getByRole("button", { name: "Save on this device", exact: true })
      .click();
  }
  await page.goto("/compare");
  await expect(
    page
      .getByRole("heading", {
        name: "123 Low St, Columbus, OH 43201",
        exact: true,
      })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open this one", exact: true })
    .click();
  await expect(
    page.getByText("Advertised rent $1,100", { exact: true }),
  ).toBeVisible();
});

test("multi-line installment lease uses the property and base-rent allocation, not office or permit amounts", async ({
  page,
}) => {
  await page.goto("/analyze/upload");
  await page.getByLabel("Lease document", { exact: true }).setInputFiles({
    name: "installment-lease.pdf",
    mimeType: "application/pdf",
    buffer: pdf(installmentLease),
  });
  await expect(page).toHaveURL(/analyze\/review/);
  await expect(page.getByLabel("Property address")).toHaveValue(
    "55 W. 11th Apt. ABCD",
  );
  await expect(page.getByLabel("Monthly base rent")).toHaveValue("$3,200");
  await expect(page.getByLabel("Security deposit")).toHaveValue("$3,200");
  await expect(page.getByLabel("Lease term", { exact: true })).toHaveValue(
    "12",
  );
  await expect(page.getByLabel("Bedrooms", { exact: true })).toHaveValue("");
  await expect(
    page.getByRole("region", { name: "Extraction notes" }),
  ).toContainText("Electricity is paid separately");
  await page.getByRole("button", { name: "Confirm & analyze" }).click();
  await page.getByRole("button", { name: "See the overview" }).click();
  await page.getByRole("link", { name: "True cost", exact: true }).click();
  await expect(
    page.getByText("$3,745.42", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("$7,555", { exact: true }).first()).toBeVisible();
});

test("seven-person sharing survives saving and supports validated custom rent amounts", async ({
  page,
}) => {
  const source = installmentLease
    .replaceAll("3,200", "3,000")
    .replaceAll("3,690", "3,490");
  await page.goto("/analyze/paste");
  await page.getByLabel("Lease or listing text", { exact: true }).fill(source);
  await page.getByRole("button", { name: "Review details" }).click();
  await page
    .getByLabel("People splitting the costs", { exact: true })
    .fill("7");
  const table = page.getByRole("region", {
    name: "Household and personal costs",
  });
  const installment = table.getByRole("row").filter({
    has: page.getByRole("rowheader", {
      name: "Regular installment",
      exact: true,
    }),
  });
  await expect(installment.getByRole("cell").nth(1)).toHaveText("$498.57");
  await expect(page.getByLabel("Monthly base rent")).toHaveValue("$3,000");
  await page.getByRole("button", { name: "Confirm & analyze" }).click();
  await page.getByRole("button", { name: "See the overview" }).click();
  await expect(installment.getByRole("cell").nth(1)).toHaveText("$498.57");
  await page
    .getByRole("button", { name: "Save on this device", exact: true })
    .click();
  await page.goto("/saved");
  await page.getByRole("button", { name: "Open report", exact: true }).click();
  await expect(installment.getByRole("cell").nth(1)).toHaveText("$498.57");
  await page
    .getByRole("button", { name: "Set or change your split", exact: true })
    .click();
  await page
    .getByLabel("People splitting the costs", { exact: true })
    .fill("2");
  await page
    .getByLabel("How is base rent split?", { exact: true })
    .selectOption("custom");
  await page.getByLabel("Person 1 base rent ($)", { exact: true }).fill("1000");
  await page.getByLabel("Person 2 base rent ($)", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Apply split", exact: true }).click();
  await expect(
    page
      .getByText(
        "Custom rent amounts must add up to the household base rent.",
        { exact: true },
      )
      .last(),
  ).toBeVisible();
  await page.getByLabel("Person 2 base rent ($)", { exact: true }).fill("2000");
  await page
    .getByLabel("Which person are you?", { exact: true })
    .selectOption("1");
  await page.getByRole("button", { name: "Apply split", exact: true }).click();
  await expect(installment.getByRole("cell").nth(1)).toHaveText("$2,245");
  await expect(
    table
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: "Base rent", exact: true }),
      })
      .getByRole("cell")
      .first(),
  ).toHaveText("$3,000");
  await page
    .getByRole("button", { name: "Save on this device", exact: true })
    .click();
  await page.reload();
  await expect(installment.getByRole("cell").nth(1)).toHaveText("$2,245");
  await page.goto("/report");
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download report", exact: true })
    .click();
  expect(await readFile((await (await downloaded).path())!, "utf8")).toContain(
    "Regular installment: household $3,490; your share $2,245",
  );
});

test("per-person budget finds a whole-unit listing and carries group size into review", async ({
  page,
}) => {
  await page.route("**/api/listings", (route) =>
    route.fulfill({
      json: {
        listings: [
          {
            id: "group-place",
            address: "123 Group St, Columbus, OH",
            rent: 349000,
            bedrooms: 4,
            bathrooms: 2,
            distanceMiles: 1,
            description: "",
            source: "Test provider",
          },
        ],
      },
    }),
  );
  await page.goto("/preferences");
  await page
    .getByLabel("This budget is for", { exact: true })
    .selectOption("person");
  await page
    .getByLabel("People sharing the listing", { exact: true })
    .fill("7");
  await page
    .getByLabel("Maximum monthly rent ($)", { exact: true })
    .fill("600");
  await page
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Saved on this device");
  await page.reload();
  await expect(
    page.getByLabel("This budget is for", { exact: true }),
  ).toHaveValue("person");
  await expect(
    page.getByLabel("People sharing the listing", { exact: true }),
  ).toHaveValue("7");
  await page.getByRole("link", { name: "See matching listings" }).click();
  await expect(
    page.getByText(/Estimated personal advertised rent:.*498.57/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Analyze this listing", exact: true })
    .click();
  await expect(page.getByLabel("Monthly base rent")).toHaveValue("$3,490");
  await expect(
    page.getByLabel("People splitting the costs", { exact: true }),
  ).toHaveValue("7");
});
