import { orderReceiptEmailHtml } from './email-templates';
import { EmailQueueService } from './email-queue.service';

describe('Order invoice + receipt email', () => {
  it('renders purchased items, discounts and payment details', () => {
    const html = orderReceiptEmailHtml({
      customerName: 'Bea Buyer',
      customerEmail: 'buyer@example.com',
      orderId: 'order-1234',
      invoiceNumber: 'INV-ORDER1234',
      orderDate: new Date('2026-12-23T10:00:00Z'),
      status: 'COMPLETED',
      currency: 'GBP',
      items: [
        {
          title: 'Bluetooth Headphones',
          quantity: 2,
          unitPrice: 25,
          lineTotal: 50,
          variantSummary: 'colour: black',
        },
      ],
      serviceBookings: [
        { name: 'Gift wrapping', amount: 5 },
      ],
      giftCardPurchases: [{ label: 'Birthday Card', amount: 10 }],
      subtotal: 65,
      discounts: [
        { label: 'Coupon (SAVE5)', amount: 5 },
        { label: 'Gift card applied (GC12***********1234)', amount: 20 },
      ],
      shippingFee: 4.99,
      totalPaid: 44.99,
      payment: {
        method: 'Card (Stripe)',
        status: 'paid',
        reference: 'pi_123',
        mcomChargeId: 'ch_123',
        amount: 44.99,
        currency: 'GBP',
        date: new Date('2026-12-23T10:05:00Z'),
      },
      shippingAddress: {
        recipientName: 'Bea Buyer',
        addressLine1: '1 Market Street',
        city: 'London',
        state: 'Greater London',
        postalCode: 'E1 6AN',
        country: 'United Kingdom',
      },
      viewOrderUrl: 'https://mall.example.com/dashboard/store/orders',
    });

    expect(html).toContain('INV-ORDER1234');
    expect(html).toContain('Bluetooth Headphones');
    expect(html).toContain('£50.00');
    expect(html).toContain('Gift wrapping');
    expect(html).toContain('Birthday Card');
    expect(html).toContain('Coupon (SAVE5)');
    expect(html).toContain('Gift card applied (GC12***********1234)');
    expect(html).toContain('Card (Stripe)');
    expect(html).toContain('pi_123');
    expect(html).toContain('ch_123');
    expect(html).toContain('1 Market Street');
    expect(html).toContain('Total paid');
  });

  it('dispatches a queued order receipt with the order details', async () => {
    const service = Object.create(EmailQueueService.prototype) as any;
    const order = {
      id: 'order-1234',
      status: 'COMPLETED',
      total: 44.99,
      created_at: new Date('2026-12-23T10:00:00Z'),
      estimatedShippingFee: 4.99,
      couponCode: 'SAVE5',
      couponDiscountApplied: 5,
      giftCardCode: 'GC12345678901234',
      giftCardAmountApplied: 20,
      user: {
        id: 'buyer-1',
        firstName: 'Bea',
        lastName: 'Buyer',
        email: 'buyer@example.com',
      },
      items: [
        {
          quantity: 2,
          price: 25,
          selectedVariants: null,
          product: { title: 'Bluetooth Headphones' },
        },
      ],
      payment: {
        paymentMethod: 'stripe',
        status: 'paid',
        transactionId: 'pi_123',
        providerRef: 'pi_123',
        mcomChargeId: 'ch_123',
        amount: 44.99,
        currency: 'GBP',
        created_at: new Date('2026-12-23T10:05:00Z'),
      },
      shippingAddress: null,
      productServiceBookings: [],
      appliedOffer: null,
    };
    service.orderRepository = {
      findOne: jest.fn().mockResolvedValue(order),
    };
    service.giftCardRepository = {
      find: jest.fn().mockResolvedValue([]),
    };
    const sendOrderReceiptEmail = jest.fn().mockResolvedValue(undefined);
    service.emailService = { sendOrderReceiptEmail };

    await service.dispatchOrderReceipt({
      id: 'queue-1',
      recipientEmail: 'buyer@example.com',
      payload: { orderId: 'order-1234' },
    });

    expect(sendOrderReceiptEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'buyer@example.com',
        receipt: expect.objectContaining({
          invoiceNumber: 'INV-ORDER1234',
          totalPaid: 44.99,
          payment: expect.objectContaining({
            method: 'Card (Stripe)',
            reference: 'pi_123',
            amount: 44.99,
          }),
        }),
      }),
    );
    const receipt = sendOrderReceiptEmail.mock.calls[0][0].receipt;
    expect(receipt.items[0]).toEqual(
      expect.objectContaining({
        title: 'Bluetooth Headphones',
        quantity: 2,
        unitPrice: 25,
        lineTotal: 50,
      }),
    );
    expect(receipt.discounts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Coupon (SAVE5)', amount: 5 }),
        expect.objectContaining({
          label: expect.stringContaining('Gift card applied'),
          amount: 20,
        }),
      ]),
    );
  });
});
