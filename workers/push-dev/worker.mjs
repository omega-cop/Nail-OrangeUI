import { WorkerEntrypoint } from 'cloudflare:workers';
import handler from './index.mjs';
import { appointmentPush } from './appointments.mjs';

export class AppointmentTask extends WorkerEntrypoint {
  refresh(uid, booking) { return appointmentPush(this.env).refresh(uid, booking); }
  reconcile(uid) { return appointmentPush(this.env, { tasks: this.ctx.exports.AppointmentWork }).reconcile(uid); }
  deliver(job) { return appointmentPush(this.env, { tasks: this.ctx.exports.AppointmentWork }).deliver(job); }
}

// These internal-only RPCs get their own invocation. Delivery verifies Firestore
// again after preparation, without a queue or asynchronous handoff before send.
export class AppointmentWork extends WorkerEntrypoint {
  reconcilePage(uid, field, from, until, kinds, now, cursor) {
    return appointmentPush(this.env).reconcilePage(uid, field, from, until, kinds, now, cursor);
  }

  prepareDelivery(job, due) { return appointmentPush(this.env).prepareDelivery(job, due); }
}

export default handler;
