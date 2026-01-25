/**
 * k6 Load Test Script
 * Tests API endpoints under load with realistic scenarios
 *
 * Run with: k6 run load-tests/api-test.js
 * Run with options: k6 run --vus 50 --duration 2m load-tests/api-test.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const chatLatency = new Trend('chat_latency');
const studyLatency = new Trend('study_latency');

// Test configuration
export const options = {
  // Stages: ramp up, sustain, ramp down
  stages: [
    { duration: '30s', target: 20 },  // Ramp up to 20 users
    { duration: '1m', target: 50 },   // Ramp up to 50 users
    { duration: '2m', target: 50 },   // Sustain at 50 users
    { duration: '30s', target: 20 },  // Ramp down to 20
    { duration: '30s', target: 0 },   // Ramp down to 0
  ],

  // Thresholds for pass/fail
  thresholds: {
    // 95th percentile response time should be < 500ms
    http_req_duration: ['p(95)<500'],
    // Error rate should be < 1%
    errors: ['rate<0.01'],
    // Custom latency thresholds
    chat_latency: ['p(95)<1000'],
    study_latency: ['p(95)<800'],
  },
};

// Configuration - update these for your environment
const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Mock authentication token - in real tests, generate valid tokens
const AUTH_TOKEN = __ENV.AUTH_TOKEN || 'test-token';

// Headers for authenticated requests
const headers = {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${AUTH_TOKEN}`,
};

/**
 * Test the chat title generation endpoint
 */
function testChatTitle() {
  const payload = JSON.stringify({
    message: 'What does the Bible say about love?',
  });

  const start = Date.now();
  const response = http.post(`${BASE_URL}/api/chat/title`, payload, { headers });
  const duration = Date.now() - start;

  chatLatency.add(duration);

  const success = check(response, {
    'chat title status is 200 or 401': (r) => r.status === 200 || r.status === 401,
    'chat title has response': (r) => {
      if (r.status === 200) {
        const body = JSON.parse(r.body);
        return body.title !== undefined;
      }
      return true; // 401 is acceptable for unauthenticated tests
    },
  });

  errorRate.add(!success);
}

/**
 * Test the chat create endpoint
 */
function testChatCreate() {
  const payload = JSON.stringify({
    title: 'Test Chat',
    category: 'general',
  });

  const response = http.post(`${BASE_URL}/api/chat/create`, payload, { headers });

  const success = check(response, {
    'chat create status is 200, 401, or 403': (r) =>
      r.status === 200 || r.status === 401 || r.status === 403,
  });

  errorRate.add(!success);
}

/**
 * Test the study context endpoint
 */
function testStudyContext() {
  const payload = JSON.stringify({
    reference: 'John 3:16',
    verseText: 'For God so loved the world...',
    translation: 'ESV',
  });

  const start = Date.now();
  const response = http.post(`${BASE_URL}/api/study/context`, payload, { headers });
  const duration = Date.now() - start;

  studyLatency.add(duration);

  const success = check(response, {
    'study context status is valid': (r) =>
      r.status === 200 || r.status === 401 || r.status === 403,
  });

  errorRate.add(!success);
}

/**
 * Test the word study endpoint
 */
function testWordStudy() {
  const payload = JSON.stringify({
    searchTerm: 'agape',
  });

  const start = Date.now();
  const response = http.post(`${BASE_URL}/api/study/word`, payload, { headers });
  const duration = Date.now() - start;

  studyLatency.add(duration);

  const success = check(response, {
    'word study status is valid': (r) =>
      r.status === 200 || r.status === 401 || r.status === 403,
  });

  errorRate.add(!success);
}

/**
 * Test rate limiting by making rapid requests
 */
function testRateLimiting() {
  const payload = JSON.stringify({
    message: 'Quick test message',
  });

  // Make several rapid requests
  for (let i = 0; i < 5; i++) {
    const response = http.post(`${BASE_URL}/api/chat/title`, payload, { headers });

    // Check for rate limit headers
    check(response, {
      'has rate limit header': (r) => r.headers['X-Ratelimit-Remaining'] !== undefined,
    });
  }
}

/**
 * Test validation by sending invalid data
 */
function testValidation() {
  // Missing required field
  const invalidPayload = JSON.stringify({
    notAValidField: true,
  });

  const response = http.post(`${BASE_URL}/api/chat/title`, invalidPayload, { headers });

  check(response, {
    'validation returns 400 or 401': (r) => r.status === 400 || r.status === 401,
  });
}

/**
 * Main test function - executed for each virtual user
 */
export default function () {
  // Randomize which endpoint to test
  const rand = Math.random();

  if (rand < 0.3) {
    testChatTitle();
  } else if (rand < 0.5) {
    testChatCreate();
  } else if (rand < 0.7) {
    testStudyContext();
  } else if (rand < 0.85) {
    testWordStudy();
  } else if (rand < 0.95) {
    testRateLimiting();
  } else {
    testValidation();
  }

  // Random sleep between 1-3 seconds to simulate real user behavior
  sleep(Math.random() * 2 + 1);
}

/**
 * Setup function - runs once before tests
 */
export function setup() {
  console.log(`Starting load test against: ${BASE_URL}`);

  // Optional: verify the server is reachable
  const response = http.get(`${BASE_URL}/api/chat/stream`);
  if (response.status !== 200 && response.status !== 405) {
    console.warn(`Warning: Health check returned status ${response.status}`);
  }

  return { startTime: Date.now() };
}

/**
 * Teardown function - runs once after all tests
 */
export function teardown(data) {
  const duration = (Date.now() - data.startTime) / 1000;
  console.log(`Load test completed in ${duration.toFixed(2)} seconds`);
}
