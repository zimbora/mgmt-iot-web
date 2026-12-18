jest.mock('../../server/controllers/response', () => ({
  send: jest.fn(),
  error: jest.fn()
}));

jest.mock('../../server/models/sensors', () => ({
  add: jest.fn((...args) => args[args.length - 1](null, [{}])),
  update: jest.fn((...args) => args[args.length - 1](null, [{}]))
}));

const ctrl = require('../../server/controllers/sensors');
const response = require('../../server/controllers/response');
const Sensor = require('../../server/models/sensors');

describe('server/controllers/sensors readable support', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('passes readable to model add on device sensor creation', () => {
    const req = {
      params: { device_id: 17 },
      body: {
        ref: 'temperature',
        name: 'Temperature',
        type: 'number',
        property: '',
        readable: false
      }
    };
    const res = {};

    ctrl.add(req, res, jest.fn());

    expect(Sensor.add).toHaveBeenCalledWith(
      null,
      17,
      'temperature',
      'Temperature',
      'number',
      '',
      undefined,
      undefined,
      false,
      expect.any(Function)
    );
    expect(response.send).toHaveBeenCalledWith(res, [{}]);
  });

  it('passes graph to model add on device sensor creation', () => {
    const graph = { type: 'area', yscale: 'zero' };
    const req = {
      params: { device_id: 17 },
      body: { ref: 't', name: 'T', type: 'number', graph }
    };

    ctrl.add(req, {}, jest.fn());

    expect(Sensor.add.mock.calls[0][7]).toEqual(graph);
  });

  it.each([
    [{ type: 'pie' }, 'number'],
    [{ type: 'line' }, 'string'],
    [{ type: 'text' }, 'number'],
    [{ type: 'text', yscale: 'zero' }, 'string']
  ])('rejects invalid graph %j for sensor type %s', (graph, type) => {
    const req = {
      params: { device_id: 17 },
      body: { ref: 't', name: 'T', type, graph }
    };

    ctrl.add(req, {}, jest.fn());

    expect(Sensor.add).not.toHaveBeenCalled();
    expect(response.error).toHaveBeenCalledWith({}, 400, expect.any(String));
  });

  it('stores graph updates as a parsed object', () => {
    const req = { body: { sensor_id: 3, property: 'graph', value: '{"type":"bar","yscale":"zero"}' } };

    ctrl.update(req, {}, jest.fn());

    expect(Sensor.update).toHaveBeenCalledWith(3, 'graph', { type: 'bar', yscale: 'zero' }, expect.any(Function));
  });

  it.each(['not json', '{"type":"pie"}'])('rejects invalid graph update %s', (value) => {
    const req = { body: { sensor_id: 3, property: 'graph', value } };

    ctrl.update(req, {}, jest.fn());

    expect(Sensor.update).not.toHaveBeenCalled();
    expect(response.error).toHaveBeenCalledWith({}, 400, expect.any(String));
  });
});
