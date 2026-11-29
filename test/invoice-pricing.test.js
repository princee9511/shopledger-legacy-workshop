'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

test('CURRENT BEHAVIOUR: order pricing applies the HSN slab and splits GST', () => {
  const items = [
    { id: 1, name: 'Ghee', hsn: '0405', price: 100, qty: 1 }
  ];

  assert.deepEqual(pricing.computeTotals(items, ''), {
    subtotal: 100,
    discount: 0,
    taxable: 100,
    tax: 12,
    cgst: 6,
    sgst: 6,
    total: 112,
    lines: [{
      id: 1,
      name: 'Ghee',
      hsn: '0405',
      gstPercent: 12,
      gross: 100,
      discount: 0,
      taxable: 100,
      tax: 12,
      net: 112
    }]
  });
});

test('invoice uses the HSN slab when gstRate is absent', () => {
  const order = {
    items: [{ id: 1, name: 'Ghee', sku: 'DRY-001', hsn: '0405', price: 100, qty: 1 }]
  };

  const ledgerTotals = pricing.computeTotals(order.items, '');
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(ledgerTotals.tax, 12);
  assert.equal(ledgerTotals.total, 112);
  assert.equal(invoiceFigures.rows[0].gstPercent, 12);
  assert.equal(invoiceFigures.tax, 12);
  assert.equal(invoiceFigures.cgst, 6);
  assert.equal(invoiceFigures.sgst, 6);
  assert.equal(invoiceFigures.total, 112);
});

test('invoice GST breakdown and total match order pricing for an HSN item with a coupon', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1 }];
  const order = { items, coupon: 'SAVE10' };
  const ledgerTotals = pricing.computeTotals(items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.deepEqual({
    subtotal: invoiceFigures.subtotal,
    discount: invoiceFigures.discount,
    tax: invoiceFigures.tax,
    cgst: invoiceFigures.cgst,
    sgst: invoiceFigures.sgst,
    total: invoiceFigures.total,
    gstPercent: invoiceFigures.rows[0].gstPercent,
    lineTax: invoiceFigures.rows[0].lineTax
  }, {
    subtotal: ledgerTotals.subtotal,
    discount: ledgerTotals.discount,
    tax: ledgerTotals.tax,
    cgst: ledgerTotals.cgst,
    sgst: ledgerTotals.sgst,
    total: ledgerTotals.total,
    gstPercent: ledgerTotals.lines[0].gstPercent,
    lineTax: ledgerTotals.lines[0].tax
  });
});

test('invoice percent coupon uses the order discount cap and post-discount GST', () => {
  const items = [{ id: 2, name: 'Tea', sku: 'BEV-001', hsn: '0902', price: 2000, qty: 1 }];
  const order = { items, coupon: 'SAVE10' };

  const ledgerTotals = pricing.computeTotals(items, order.coupon);
  const invoiceFigures = invoice.computeInvoiceFigures(order);

  assert.equal(ledgerTotals.discount, 150);
  assert.equal(ledgerTotals.tax, 333);
  assert.equal(ledgerTotals.total, 2183);
  assert.equal(invoiceFigures.discount, 150);
  assert.equal(invoiceFigures.tax, 333);
  assert.equal(invoiceFigures.cgst, 166.5);
  assert.equal(invoiceFigures.sgst, 166.5);
  assert.equal(invoiceFigures.total, 2183);
});

test('invoice ignores an inactive coupon and uses the HSN slab', () => {
  const order = {
    items: [{ name: 'Rice', hsn: '1006', price: 1000, qty: 1 }],
    coupon: 'DIWALI20'
  };

  const totals = pricing.computeTotals(order.items, order.coupon);
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(totals.discount, 0);
  assert.equal(figures.discount, 0);
  assert.equal(figures.tax, 50);
  assert.equal(figures.total, 1050);
});

test('rendered invoice total matches the order ledger without a mismatch notice', () => {
  const html = invoice.render({
    id: 17,
    date: '29/11/2026',
    customer: 'Walk-in',
    status: 'completed',
    paymentMode: 'cash',
    items: [{ name: 'Ghee', sku: 'DRY-001', hsn: '0405', price: 100, qty: 1 }],
    total: 112
  });

  assert.match(html, /Invoice Total<\/td><td class="r">₹112\.00/);
  assert.doesNotMatch(html, /differs from Order Ledger recorded total/);
});
