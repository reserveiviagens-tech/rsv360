import { Router } from 'express';
import { PIXService } from '../services/pix.service';
import { PaymentProviderNotConfiguredError } from '../services/payment.service';
import { requireAuthenticatedEnterpriseId } from '../lib/authenticated-enterprise';

const router = Router();
const pixService = new PIXService();

function pixErrorStatus(error: unknown): number {
  if (error instanceof PaymentProviderNotConfiguredError) return 503;
  return 500;
}

router.post('/', async (req, res) => {
  try {
    const enterpriseId = requireAuthenticatedEnterpriseId(req, res);
    if (!enterpriseId) return;
    const result = await pixService.createPIXCharge(enterpriseId, req.body);
    res.json(result);
  } catch (error) {
    res.status(pixErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pixService.getPIXCharge(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(pixErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.post('/:id/cancel', async (req, res) => {
  try {
    const result = await pixService.cancelPIXCharge(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(pixErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.get('/:id/qrcode', async (req, res) => {
  try {
    const charge = await pixService.getPIXCharge(req.params.id);
    const qrCode = await pixService.generateQRCode(charge.qrCode || '');
    res.json({ qrCode });
  } catch (error) {
    res.status(pixErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.get('/:id/status', async (req, res) => {
  try {
    const status = await pixService.checkPIXStatus(req.params.id);
    res.json({ status });
  } catch (error) {
    res.status(pixErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

router.get('/', async (req, res) => {
  try {
    const result = await pixService.listPIXCharges();
    res.json(result);
  } catch (error) {
    res.status(pixErrorStatus(error)).json({
      error: (error as Error).message,
      code: error instanceof PaymentProviderNotConfiguredError ? error.code : undefined,
    });
  }
});

export default router;
