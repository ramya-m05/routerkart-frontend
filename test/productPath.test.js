import test from "node:test";
import assert from "node:assert/strict";
import { productIdFromParam, productPath } from "../src/utils/seo.js";

const id = "69ec62e57aea89c72bf1fdc8";
const name = "TP-Link TL-WDR4300 N750 Wireless Dual Band Gaming Router (Black) (Refurbished)";

test("links use the product's link name, with no ID", () => {
  assert.equal(productPath({ _id: id, name, slug: "tp-link-tl-wdr4300" }), "/product/tp-link-tl-wdr4300");
});

test("a product without a usable link name keeps the old name-and-ID link", () => {
  const old = "/product/tp-link-tl-wdr4300-n750-wireless-dual-band-gaming-router-black-refurbished-69ec62e57aea89c72bf1fdc8";
  assert.equal(productPath({ _id: id, name }), old);
  assert.equal(productPath({ _id: id, name, slug: "" }), old);
  assert.equal(productPath({ _id: id, name, slug: "../admin" }), old);
  assert.equal(productPath({}), "/store");
});

test("the address bar part is read as an ID when it ends in one, otherwise as a link name", () => {
  assert.equal(productIdFromParam(id), id);
  assert.equal(productIdFromParam(`some-name-${id}`), id);
  assert.equal(productIdFromParam("tp-link-tl-wdr4300"), "tp-link-tl-wdr4300");
});
