'use strict';

module.exports = {
  UPDATE_CASES: {
    'nothing chosen': {},
    'functional only': { 2: true },
    'analytics only': { 3: true },
    'marketing only': { 4: true },
    'analytics and marketing': { 3: true, 4: true },
    'all categories': { 2: true, 3: true, 4: true, 5: true },
  },
};
