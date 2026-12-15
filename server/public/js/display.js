var Display = {

	showSensorsLogs : (sensorId,type,graph)=>{

    if(typeof graph === 'string'){
      try{ graph = JSON.parse(graph) }catch(e){ graph = null }
    }
    const dId = deviceID ?? deviceId;
    api.getSensorLogs(dId,sensorId,(err,res)=>{
      if(err) console(err);
      else if(res?.length > 0){
        if(graph?.type === 'text'){
          Display.showList('value',res);
        }else if(isNumber(res[0].value)){
          Display.drawLinearChart('value',res,graph);
        }else if((res[0].value)){
          Display.showList('value',res);
        }
        else console.log("format not supported");
      }else{
        console.log("no elements found");
        $('#modalNoResults').modal('show');
      }
    })
  },

	showActuatorsLogs : (actuatorId,type)=>{

    const dId = deviceId;
    api.getActuatorLogs(dId,actuatorId,(err,res)=>{
      if(err) console(err);
      else if(res?.length > 0){
        if(isNumber(res[0].value)){
          Display.drawLinearChart('value',res);
        }else if((res[0].value)){
          Display.showActuatorList('value',res);
        }
        else console.log("format not supported");
      }else{
        console.log("no elements found");
        $('#modalNoResults').modal('show');
      }
    })
  },

	showDeviceLogs : (sensor)=>{

    const dId = deviceID ?? deviceId;
    api.getDeviceLogs(dId,sensor,(err,res)=>{
      if(err) console(err);
      if(res?.length > 0 && typeof res[0][sensor] === "string" )
        Display.showList(sensor,res);
      else
        Display.drawLinearChart(sensor,res);
    })
  },

  showFwLogs : (sensor)=>{

    const dId = deviceID ?? deviceId;
    api.getFwLogs(dId,sensor,(err,res)=>{
      if(err) console(err);
      if(res?.length > 0 && typeof res[0][sensor] === "string" )
        Display.showList(sensor,res);
      else
        Display.drawLinearChart(sensor,res);
    })
  },

	drawLinearChart : (sensor,reversedData,graph)=>{

    const data = [...reversedData].reverse();

    let option = {
      legend:{
        data:[sensor],
        type:"scroll"
      },
      tooltip: {
        trigger: 'axis',
        formatter: function (params) {
          const item = data[params[0].dataIndex];
          let extra = '';
          if(item && item.confirmed !== undefined){
            extra = item.confirmed
              ? ' <span style="color:green">&#10003;</span>'
              : ' <span style="color:red">&#10007;</span>';
          }
          return 'date: '+moment.unix(Number(params[0].axisValue)).local().format('YYYY/MM/DD HH:mm') + '<br />' + sensor+': '+params[0].value + extra;
        }
      },
      dataZoom:[{type:'inside'}],
      xAxis: {
        name: 'time',
        nameLocation: 'center',
        nameGap:20,
        nameTextStyle:{
          fontWeight:'bold',
        },
        data: data.map(function (item) {
          return moment.utc(item.createdAt, 'YYYY-MM-DD HH:mm:ss').unix();
        }),
        axisLabel: {
          formatter: function (value, idx) {
            return moment.unix(value).format('DD HH:mm');
          }
        },
      },
      yAxis: {
        ...(graph?.yscale === 'zero' ? { min: 0 } : (graph?.yscale === 'auto' ? { scale: true } : {})),
        /*
        name: 'values',
        nameLocation: 'center',
        nameGap:35,
        nameTextStyle:{
          fontWeight:'bold',
        },
        */
      },
      series: [
        {
          data: data.map(function (item) {
            if(sensor == "status"){
              return item[sensor] == "online" ? 1 : 0;
            }else return item[sensor];
          }),
          name:sensor,
          type: (graph?.type === 'area' || graph?.type === 'step') ? 'line' : (graph?.type ?? 'line'),
          smooth: !graph?.type || graph.type === 'line' || graph.type === 'area',
          ...(graph?.type === 'area' ? { areaStyle: {} } : {}),
          ...(graph?.type === 'step' ? { step: 'end' } : {})
        }
      ]
    };

    ctx.setOption(option)

    $('#modalChartLogs').one('shown.bs.modal', function () {
      ctx.resize();
    });

    $('#modalChartLogs').modal('show');
  },

	showList : (sensor,reversedData)=>{
    Display.calculateTimeDifference(reversedData);
    // Sort the array
    const data = [...reversedData]
    table_list.clear();
    data.map((item,i)=>{
      if(data?.duration)
        data.duration = 0;
      table_list.row.add([
        moment.utc(item.createdAt, 'YYYY-MM-DD HH:mm:ss').local().format('YYYY/MM/DD HH:mm:ss'),item[sensor],item.duration
      ]).draw(true);
    })

    table_list.order([0, 'desc']).draw();
    $('#modalListLogs').modal('show');
  },

	showActuatorList : (sensor,reversedData)=>{
    Display.calculateTimeDifference(reversedData);
    // Sort the array
    const data = [...reversedData].reverse();
    table_list.clear();
    data.map((item,i)=>{
      if(data?.duration)
        data.duration = 0;
      const confirmed = item.confirmed
        ? '<i class="bi bi-check-circle-fill" style="color:green" title="confirmed"></i>'
        : '<i class="bi bi-x-circle-fill" style="color:red" title="not confirmed"></i>';
      table_list.row.add([
        moment.utc(item.createdAt, 'YYYY-MM-DD HH:mm:ss').local().format('YYYY/MM/DD HH:mm:ss'),item[sensor],confirmed,item.duration
      ]).draw(true);
    })

    table_list.order([0, 'desc']).draw();
    $('#modalListLogs').modal('show');
  },

  showListMqtt : (reversedData)=>{
    const data = reversedData;
    table_mqtt_list.clear();
    data.forEach((item)=>{
      table_mqtt_list.row.add([
        moment.utc(item.createdAt, 'YYYY-MM-DD HH:mm:ss').local().format('YYYY/MM/DD HH:mm:ss'),
        item.source,
        item.action,
        item.payload
      ]);
    })

    table_mqtt_list.order([0, 'desc']).draw();
    $('#modalListMqttLogs').modal('show');
  },

	calculateTimeDifference : (data)=>{

    data.slice(1).forEach((item, i) => {
      // data is newest-first; data[i] is newer, item is older
      let current = moment.utc(data[i].createdAt, 'YYYY-MM-DD HH:mm:ss').unix();
      let previous = moment.utc(item.createdAt, 'YYYY-MM-DD HH:mm:ss').unix();

      item.duration = Display.getDifference(current,previous);
      return;
    });
    let previous = moment.utc(data[0].createdAt, 'YYYY-MM-DD HH:mm:ss').unix();
    let current = moment.utc().unix();
    data[0].duration = Display.getDifference(current,previous);
  },

	getDifference : (current, previous)=>{
    // calculate difference in seconds
    let differenceInSeconds = (current - previous) % 60;
    differenceInSeconds = differenceInSeconds.toFixed(0);
    let sec_str = String(differenceInSeconds).padStart(2, '0');

    // you can convert the difference to minutes, hours etc.
    let differenceInMinutes = (current - previous) % 3600 / 60;
    differenceInMinutes = Math.floor(differenceInMinutes);
    let min_str = String(differenceInMinutes).padStart(2, '0');

    let differenceInHours = (current - previous) / 3600;
    differenceInHours = Math.floor(differenceInHours);
    let hour_str = String(differenceInHours).padStart(2, '0');
    let time = hour_str+":"+min_str+":"+sec_str;
    return time;
  }

}

// Extended: accepts numbers and numeric strings, including ones surrounded by matching quotes (' or ").
function isNumber(val) {
  if (typeof val === 'number') return Number.isFinite(val);

  // Handle String objects (new String(...))
  if (val instanceof String) {
    return isNumber(val.valueOf());
  }

  if (typeof val === 'string') {
    let s = val.trim();
    if (!s) return false;

    // Strip matching surrounding quotes: '...'(single) or "..."(double)
    const quote = s[0];
    if ((quote === "'" || quote === '"') && s[s.length - 1] === quote) {
      s = s.slice(1, -1).trim();
      if (!s) return false;
    }

    const n = Number(s);
    return Number.isFinite(n);
  }

  return false;
}

function isString(val) {
  return typeof val === 'string';
}
