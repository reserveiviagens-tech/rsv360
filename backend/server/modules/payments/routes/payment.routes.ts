import { Router } from 'express';
import {
  PaymentService,
  PaymentProviderNotConfiguredError,
} from '../services/payment.service';
import { requireAuthenticatedEnterpriseId } from '../lib/authenticated-enterprise';

const router = Router();
const paymentService = new PaymentService();

function paymentErrorStatus(error: unknown): number {
  if (error instanceof PaymentProviderNotConfiguredError) return 503;
  return 500;
}

router.post('/', async (req, res) => {
  try {
    const enterpriseId = requireAuthenticatedEnterpriseId(req, res);
    if (!enterpriseId) return;
    const result = await paymentService.createPayment(enterpriseId, req.body);
    res.json(result);
  } catch (error) {
    res.status(paymentErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.get('/', async (req, res) => {
  try {
    const filters = req.query;
    const enterpriseId = requireAuthenticatedEnterpriseId(req, res);
    if (!enterpriseId) return;
    const result = await paymentService.listPayments(enterpriseId, filters as any);
    res.json(result);
  } catch (error) {
    res.status(paymentErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const enterpriseId = requireAuthenticatedEnterpriseId(req, res);
    if (!enterpriseId) return;
    const result = await paymentService.getPayment(enterpriseId, req.params.id);
    if (!result) return res.status(404).json({ error: 'Payment not found' });
    res.json(result);
  } catch (error) {
    res.status(paymentErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.post('/:id/cancel', async (req, res) => {
  try {
    const enterpriseId = requireAuthenticatedEnterpriseId(req, res);
    if (!enterpriseId) return;
    const result = await paymentService.cancelPayment(enterpriseId, req.params.id);
    res.json(result);
  } catch (error) {
    res.status(paymentErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});


router.get('/booking/:bookingId', async (req, res) => {
  try {
    const result = await paymentService.getPaymentsByBooking(req.params.bookingId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/customer/:customerId', async (req, res) => {
  try {
    const result = await paymentService.getPaymentsByCustomer(req.params.customerId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const enterpriseId = requireAuthenticatedEnterpriseId(req, res);
    if (!enterpriseId) return;
    const result = await paymentService.getPaymentStats(enterpriseId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

router.post('/checkout/session', async (_req, res) => {
  res.status(410).json({
    error: 'Use POST /api/v1/payments/public/checkout/session with portal token',
    code: 'CHECKOUT_USE_PUBLIC_ROUTE',
  });
});

export default router;