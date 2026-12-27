'use strict';

module.exports = {
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || '0.0.0.0',
  maxPlayersPerRoom: 2,
  roomCodeLength: 6,
  // Characters that exist in Phase 1. Battle stats join this table in Phase 2.
  characterIds: ['sukuna', 'gojo', 'yuji', 'yuta', 'kashimo', 'mahito', 'jogo', 'kenjaku', 'toji', 'nanami', 'maki', 'megumi', 'nobara', 'yuki', 'higuruma'],
  mapIds: ['shinjuku-street', 'shinjuku-ruins', 'underground', 'rooftop'],
  defaultMapId: 'shinjuku-street',
};
