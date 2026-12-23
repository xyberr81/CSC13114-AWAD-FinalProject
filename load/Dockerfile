FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
WORKDIR /load
COPY api.js setup.js load.js ./
USER node
ENTRYPOINT ["node"]
CMD ["load.js"]
