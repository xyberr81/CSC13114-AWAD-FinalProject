import { context, SpanKind } from '@opentelemetry/api';
import { suppressTracing } from '@opentelemetry/core';
import type { ModelClient } from '../review/review.js';
import { inSpan } from '../trace.js';

/**
 * One span per call. The client's own tracing is off: the Anthropic SDK would add a second span and
 * send our trace id to the provider.
 */
export const tracedModel = (model: ModelClient): ModelClient => ({
  name: model.name,
  complete: (request) =>
    inSpan(
      'model call',
      { 'gen_ai.request.model': model.name },
      async (span) => {
        try {
          const reply = await context.with(suppressTracing(context.active()), () =>
            model.complete(request),
          );
          span.setAttributes({
            'leetkob.model.outcome': 'answered',
            'gen_ai.response.id': reply.providerRequestId ?? undefined,
            'gen_ai.usage.input_tokens': reply.promptTokens ?? undefined,
            'gen_ai.usage.output_tokens': reply.completionTokens ?? undefined,
            'leetkob.model.cost_usd': reply.costUsd ?? undefined,
          });
          return reply;
        } catch (error) {
          span.setAttribute('leetkob.model.outcome', request.signal.aborted ? 'timeout' : 'error');
          throw error;
        }
      },
      SpanKind.CLIENT,
    ),
});
