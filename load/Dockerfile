FROM node:22-bookworm-slim
WORKDIR /load
COPY api.js setup.js load.js ./
USER node
ENTRYPOINT ["node"]
CMD ["load.js"]
