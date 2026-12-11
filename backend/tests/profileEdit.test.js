/**
 * profileEdit.test.js — edit (PUT) and delete (DELETE) of saved birth charts.
 * Models and auth are mocked so these tests need no MongoDB.
 */
const request = require('supertest');

jest.mock('../src/middleware/auth', () => ({
  requireAuth: (req, _res, next) => { req.user = { id: 'u1', verified: true }; next(); },
}));
jest.mock('../src/models/KundliProfile', () => ({
  findOne: jest.fn(), find: jest.fn(), findOneAndDelete: jest.fn(),
  updateMany: jest.fn(), updateOne: jest.fn(), create: jest.fn(),
}));
jest.mock('../src/models/PredictionTimeline', () => ({ deleteMany: jest.fn(), create: jest.fn() }));
jest.mock('../src/models/AccuracyFeedback', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/ChatHistory', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/User', () => ({ findByIdAndUpdate: jest.fn() }));

// Valid 24-hex ObjectIds (malformed ids are now rejected with 400 before touching the DB).
const P1 = '507f1f77bcf86cd799439011';
const P2 = '507f1f77bcf86cd799439012';
const UNKNOWN = '507f1f77bcf86cd7994390ff';

const KundliProfile = require('../src/models/KundliProfile');
const PredictionTimeline = require('../src/models/PredictionTimeline');
const AccuracyFeedback = require('../src/models/AccuracyFeedback');
const ChatHistory = require('../src/models/ChatHistory');
const User = require('../src/models/User');
const app = require('../src/app');
const { hasBirthDataChanged, normalizeTime, pickNextPrimary } = require('../src/services/profileEdit');

const BIRTH = {
  name: 'Arjun', gender: 'male', dateLocal: '1993-08-14', timeLocal: '09:42',
  placeName: 'Chennai, India', lat: 13.0827, lon: 80.2707, tzIdentifier: 'Asia/Kolkata',
};

function fakeProfile(over = {}) {
  const doc = { _id: 'p1', userId: 'u1', label: 'Self', isPrimary: true, birthInput: { ...BIRTH }, ...over };
  doc.set = jest.fn((obj) => Object.assign(doc, obj));
  doc.save = jest.fn().mockResolvedValue(doc);
  doc.toObject = () => ({ ...doc });
  return doc;
}

beforeEach(() => {
  jest.clearAllMocks();
  PredictionTimeline.deleteMany.mockResolvedValue({});
  PredictionTimeline.create.mockImplementation(async (d) => ({ ...d, _id: 't1' }));
  AccuracyFeedback.deleteMany.mockResolvedValue({});
  ChatHistory.deleteMany.mockResolvedValue({});
  KundliProfile.updateMany.mockResolvedValue({});
  KundliProfile.updateOne.mockResolvedValue({});
  User.findByIdAndUpdate.mockResolvedValue({});
});

describe('profileEdit helpers', () => {
  test('normalizeTime pads and fills seconds', () => {
    expect(normalizeTime('9:42')).toBe('09:42:00');
    expect(normalizeTime('09:42:00')).toBe('09:42:00');
  });
  test('hasBirthDataChanged ignores name/gender/place label but catches time, date and coordinates', () => {
    expect(hasBirthDataChanged(BIRTH, { ...BIRTH, name: 'Arjun S', gender: 'other', placeName: 'Madras' })).toBe(false);
    expect(hasBirthDataChanged(BIRTH, { ...BIRTH, timeLocal: '09:42:00' })).toBe(false);
    expect(hasBirthDataChanged(BIRTH, { ...BIRTH, timeLocal: '10:15' })).toBe(true);
    expect(hasBirthDataChanged(BIRTH, { ...BIRTH, dateLocal: '1993-08-15' })).toBe(true);
    expect(hasBirthDataChanged(BIRTH, { ...BIRTH, lat: 11.66 })).toBe(true);
    expect(hasBirthDataChanged(BIRTH, { ...BIRTH, tzIdentifier: 'Asia/Dubai' })).toBe(true);
  });
  test('pickNextPrimary chooses the newest remaining profile', () => {
    expect(pickNextPrimary([])).toBeNull();
    const next = pickNextPrimary([
      { _id: 'a', createdAt: '2025-01-01' }, { _id: 'b', createdAt: '2026-01-01' },
    ]);
    expect(next._id).toBe('b');
  });
});

describe('PUT /api/kundli/:id (edit birth chart)', () => {
  test('changing the birth time recalculates the chart and resets audit answers + chat', async () => {
    const doc = fakeProfile();
    KundliProfile.findOne.mockResolvedValue(doc);

    const res = await request(app).put(`/api/kundli/${P1}`).send({ ...BIRTH, timeLocal: '14:30' });

    expect(res.status).toBe(200);
    expect(res.body.birthChanged).toBe(true);
    expect(doc.set).toHaveBeenCalledTimes(1);
    const patch = doc.set.mock.calls[0][0];
    expect(patch.birthInput.timeLocal).toBe('14:30');
    expect(patch.d1.lagna).toBeTruthy();
    expect(patch.yogas.length).toBeGreaterThan(3);
    expect(doc.save).toHaveBeenCalled();
    expect(PredictionTimeline.deleteMany).toHaveBeenCalled();
    expect(PredictionTimeline.create).toHaveBeenCalled();
    expect(AccuracyFeedback.deleteMany).toHaveBeenCalled();
    expect(ChatHistory.deleteMany).toHaveBeenCalled();
  });

  test('a name-only change keeps audit answers and chat history', async () => {
    const doc = fakeProfile();
    KundliProfile.findOne.mockResolvedValue(doc);

    const res = await request(app).put(`/api/kundli/${P1}`).send({ ...BIRTH, name: 'Arjun Sharma' });

    expect(res.status).toBe(200);
    expect(res.body.birthChanged).toBe(false);
    expect(AccuracyFeedback.deleteMany).not.toHaveBeenCalled();
    expect(ChatHistory.deleteMany).not.toHaveBeenCalled();
    expect(PredictionTimeline.create).toHaveBeenCalled();
  });

  test('keeps the existing gender when it is omitted', async () => {
    const doc = fakeProfile({ birthInput: { ...BIRTH, gender: 'female' } });
    KundliProfile.findOne.mockResolvedValue(doc);
    const { gender, ...noGender } = BIRTH;
    const res = await request(app).put(`/api/kundli/${P1}`).send(noGender);
    expect(res.status).toBe(200);
    expect(doc.set.mock.calls[0][0].birthInput.gender).toBe('female');
  });

  test('returns 404 for a chart that is not yours', async () => {
    KundliProfile.findOne.mockResolvedValue(null);
    const res = await request(app).put(`/api/kundli/${UNKNOWN}`).send(BIRTH);
    expect(res.status).toBe(404);
  });

  test('returns 400 for an invalid date format', async () => {
    const res = await request(app).put(`/api/kundli/${P1}`).send({ ...BIRTH, dateLocal: '14-08-1993' });
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/kundli/:id', () => {
  test('deletes the chart with its predictions, audit answers and chat, and promotes a new primary', async () => {
    KundliProfile.findOneAndDelete.mockResolvedValue({ _id: 'p1', isPrimary: true });
    KundliProfile.find.mockReturnValue({
      select: jest.fn().mockResolvedValue([{ _id: 'p0', createdAt: '2025-05-01' }, { _id: 'p2', createdAt: '2026-05-01' }]),
    });

    const res = await request(app).delete(`/api/kundli/${P1}`);

    expect(res.status).toBe(200);
    expect(res.body.deletedId).toBe('p1');
    expect(res.body.primaryProfileId).toBe('p2');
    expect(PredictionTimeline.deleteMany).toHaveBeenCalled();
    expect(AccuracyFeedback.deleteMany).toHaveBeenCalled();
    expect(ChatHistory.deleteMany).toHaveBeenCalled();
    expect(KundliProfile.updateOne).toHaveBeenCalledWith({ _id: 'p2' }, { $set: { isPrimary: true } });
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith('u1', { $set: { primaryProfileId: 'p2' } });
  });

  test('deleting a non-primary chart leaves the primary alone', async () => {
    KundliProfile.findOneAndDelete.mockResolvedValue({ _id: 'p2', isPrimary: false });
    const res = await request(app).delete(`/api/kundli/${P2}`);
    expect(res.status).toBe(200);
    expect(KundliProfile.updateOne).not.toHaveBeenCalled();
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  test('returns 404 when the chart does not exist', async () => {
    KundliProfile.findOneAndDelete.mockResolvedValue(null);
    const res = await request(app).delete(`/api/kundli/${UNKNOWN}`);
    expect(res.status).toBe(404);
  });
});
