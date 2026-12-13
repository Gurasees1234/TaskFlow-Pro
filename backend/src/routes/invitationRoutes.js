import { Router } from 'express';
import { protect } from '../middleware/auth.js';
import {
  getEmailStatus,
  verifyInvitationToken,
  acceptInvitation,
  acceptInvitationById,
  listMyPendingInvitations,
} from '../controllers/invitationController.js';

const router = Router();

// Public link token verification (for invite landing page before login/register)
router.post('/verify', verifyInvitationToken);

router.use(protect);
router.get('/email-status', getEmailStatus);
router.get('/my', listMyPendingInvitations);
router.post('/accept', acceptInvitation);
router.post('/:invitationId/accept', acceptInvitationById);

export default router;
