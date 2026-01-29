/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

interface Env {
	DOOR_ACTOR: DurableObjectNamespace;
	TRAQ_WEBHOOK_ID: string;
}

interface Payload {
	context: {
		deviceMac: string;
		deviceType: string;
		openState: string;
	};
}

export default {
	async fetch(req, env) {
		const json = await req.json<Payload>();
		if (json.context.deviceType !== 'WoContact') return new Response('OK');
		const stub = env.DOOR_ACTOR.get(env.DOOR_ACTOR.idFromName(json.context.deviceMac));
		return stub.fetch(new Request(req.url, { method: 'POST', body: JSON.stringify(json) }));
	},
} satisfies ExportedHandler<Env>;

export class DoorActor implements DurableObject {
	constructor(
		private state: DurableObjectState,
		private env: Env,
	) {}
	async fetch(req: Request) {
		const { context } = await req.json<Payload>();
		const lastState = (await this.state.storage.get<string>('state')) ?? 'close';
		if (context.openState === 'open' && lastState === 'close') {
			await Promise.all([
				this.state.storage.put('state', context.openState),
				fetch(`https://q.trap.jp/api/v3/webhooks/${this.env.TRAQ_WEBHOOK_ID}`, {
					method: 'POST',
					headers: { 'Content-Type': 'text/plain; charset=utf-8' },
					body: [':eyes:', ':eyes_center:', ':eyes_right:'][Math.floor(Math.random() * 3)],
				}),
			]);
		}
		return new Response('OK');
	}
}
