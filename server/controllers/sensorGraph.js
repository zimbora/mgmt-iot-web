var Joi = require('joi');

const NUMERIC_TYPES = ['line','area','bar','scatter','step'];

module.exports = {

  NUMERIC_TYPES,

  // returns an error message when graph is invalid or not compatible with the sensor type (null graph is valid)
  validate : (graph, sensorType)=>{
    if(graph === null || graph === undefined) return null;

    const val = Joi.object({
      type: Joi.string().valid(...NUMERIC_TYPES,'text').required(),
      yscale: Joi.string().valid('zero','auto')
    }).validate(graph);
    if(val.error) return val.error.details[0].message;

    if(sensorType === undefined) return null;
    if(graph.type === 'text' && sensorType !== 'string')
      return 'graph type text requires sensor type string';
    if(graph.type !== 'text' && sensorType === 'string')
      return 'sensor type string only supports graph type text';
    if(graph.type === 'text' && graph.yscale)
      return 'yscale is only supported for numeric graph types';
    return null;
  },

  // parses and validates a graph sent as a JSON string; returns {value, error}
  parseGraph : (raw)=>{
    let parsed;
    try{
      parsed = JSON.parse(raw);
    }catch(e){
      return { error: 'graph must be a valid JSON string' };
    }
    const error = module.exports.validate(parsed);
    return error ? { error } : { value: parsed };
  }
};
