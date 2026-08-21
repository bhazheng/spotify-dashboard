"use client";

import React, { useEffect, useState, useRef } from "react";
import * as tf from "@tensorflow/tfjs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Brain, Cpu, TrendingUp, Clock, Disc3, Loader2 } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

interface TfjsPredictorProps {
  isDataInDatabase: boolean;
  dateRange?: { start: number; end: number } | null;
}

export function TfjsPredictor({ isDataInDatabase, dateRange }: TfjsPredictorProps) {
  const [isTraining, setIsTraining] = useState(false);
  const [epochsRun, setEpochsRun] = useState(0);
  const [totalEpochsTarget, setTotalEpochsTarget] = useState(80);
  const [currentLoss, setCurrentLoss] = useState<number | null>(null);
  const [predictionData, setPredictionData] = useState<any[]>([]);
  const [isModelReady, setIsModelReady] = useState(false);
  const [backendName, setBackendName] = useState<string>("cpu");
  const [isFineTuning, setIsFineTuning] = useState(false);
  
  // Toggle between Play Count vs Time Listened
  const [metricMode, setMetricMode] = useState<"plays" | "ms">("ms");

  const modelRef = useRef<tf.LayersModel | tf.Sequential | null>(null);

  useEffect(() => {
    if (!isDataInDatabase) return;

    let isMounted = true;
    let localModelInstance: tf.LayersModel | tf.Sequential | null = null;

    const trainAndPredict = async () => {
      setIsTraining(true);
      setIsModelReady(false);
      setEpochsRun(0);
      setCurrentLoss(null);

      await tf.ready();
      if (isMounted) setBackendName(tf.getBackend());

      let historyData = await getAllValidPlaysFromDB();
      if (dateRange) {
        historyData = historyData.filter(p => new Date(p.ts).getTime() >= dateRange.start && new Date(p.ts).getTime() <= dateRange.end);
      }

      const monthlyValues: Record<string, number> = {};

      historyData.forEach((item) => {
        if (item.ms_played < 30000) return;
        const d = new Date(item.ts);
        if (isNaN(d.getTime())) return;
        
        const yearStr = d.getFullYear().toString();
        const monthStr = String(d.getMonth() + 1).padStart(2, "0");
        const ym = yearStr + "-" + monthStr;
        
        if (metricMode === "plays") {
          monthlyValues[ym] = (monthlyValues[ym] || 0) + 1;
        } else {
          monthlyValues[ym] = (monthlyValues[ym] || 0) + (item.ms_played / 3600000);
        }
      });

      const sortedKeys = Object.keys(monthlyValues).sort();
      if (sortedKeys.length < 12) {
        if (isMounted) setIsTraining(false);
        return;
      }

      const rawY = sortedKeys.map((k) => monthlyValues[k]);
      const yMax = Math.max(...rawY);
      const yMin = Math.min(...rawY);
      const yNorm = rawY.map((val) => (val - yMin) / (yMax - yMin === 0 ? 1 : yMax - yMin));
      const windowSize = 6;

      const runPrediction = async (model: tf.LayersModel | tf.Sequential) => {
        const graphData: any[] = [];

        sortedKeys.forEach((key, idx) => {
          graphData.push({
            dateLabel: key,
            actualValue: Number(rawY[idx].toFixed(1)),
            predictedValue: null,
          });
        });

        let lastWindow = yNorm.slice(-windowSize).map(v => [v]);
        const lastRealDate = new Date(sortedKeys[sortedKeys.length - 1] + "-01");

        for (let step = 1; step <= 3; step++) {
          const predNorm = tf.tidy(() => {
            const inputTensor = tf.tensor3d([lastWindow], [1, windowSize, 1]);
            const outputTensor = model.predict(inputTensor) as tf.Tensor;
            return outputTensor.dataSync()[0];
          });

          const predReal = (predNorm * (yMax - yMin) + yMin);

          const nextDate = new Date(lastRealDate);
          nextDate.setMonth(nextDate.getMonth() + step);
          const nextYearStr = nextDate.getFullYear().toString();
          const nextMonthStr = String(nextDate.getMonth() + 1).padStart(2, "0");
          const nextYM = nextYearStr + "-" + nextMonthStr;

          graphData.push({
            dateLabel: nextYM + " (AI)",
            actualValue: null,
            predictedValue: Number(Math.max(0, predReal).toFixed(1)),
          });

          lastWindow.shift();
          lastWindow.push([predNorm]);
        }

        if (isMounted) {
          setPredictionData(graphData);
          setIsModelReady(true);
          setIsTraining(false);
        }
      };

      if (modelRef.current) {
        try {
          if (modelRef.current instanceof tf.Sequential) {
             modelRef.current.dispose();
          } else {
             modelRef.current.dispose();
          }
        } catch(e) {}
        modelRef.current = null;
      }

      let model: tf.LayersModel | tf.Sequential;
      let fineTuneFlag = false;

      try {
        const modelName = metricMode === "ms" ? 'indexeddb://spotify-volume-lstm-model' : 'indexeddb://spotify-volume-lstm-model-plays';
        const loadedModel = await tf.loadLayersModel(modelName);
        
        model = loadedModel;
        model.compile({ optimizer: tf.train.adam(0.005), loss: "meanSquaredError" });
        fineTuneFlag = true;
        if (isMounted) {
          setIsFineTuning(true);
          setTotalEpochsTarget(25);
        }
      } catch(e) {
        const seqModel = tf.sequential();
        seqModel.add(tf.layers.lstm({
          units: 32,
          returnSequences: false,
          inputShape: [windowSize, 1] 
        }));
        seqModel.add(tf.layers.dropout({ rate: 0.2 }));
        seqModel.add(tf.layers.dense({ units: 16, activation: "relu" }));
        seqModel.add(tf.layers.dense({ units: 1 }));
        
        seqModel.compile({ optimizer: tf.train.adam(0.01), loss: "meanSquaredError" });
        model = seqModel;
        if (isMounted) {
          setIsFineTuning(false);
          setTotalEpochsTarget(80);
        }
      }

      modelRef.current = model;
      localModelInstance = model;

      const X_data: number[][] = [];
      const Y_data: number[] = [];

      for (let i = 0; i <= yNorm.length - windowSize - 1; i++) {
        X_data.push(yNorm.slice(i, i + windowSize).map(v => [v]) as any);
        Y_data.push(yNorm[i + windowSize]);
      }

      const xs = tf.tensor3d(X_data as unknown as number[][][], [X_data.length, windowSize, 1]);
      const ys = tf.tensor2d(Y_data, [Y_data.length, 1]);

      try {
        await model.fit(xs, ys, {
          epochs: fineTuneFlag ? 25 : 80,
          batchSize: 8,
          callbacks: {
            onEpochEnd: (epoch, logs) => {
              if (!isMounted) return;
              setEpochsRun(epoch + 1);
              setCurrentLoss(logs?.loss || 0);
            },
          },
        });
        
        const modelName = metricMode === "ms" ? 'indexeddb://spotify-volume-lstm-model' : 'indexeddb://spotify-volume-lstm-model-plays';
        await model.save(modelName);
      } finally {
        xs.dispose();
        ys.dispose();
      }

      if (!isMounted) {
        return;
      }

      await runPrediction(model);
    };

    const timer = setTimeout(() => {
      trainAndPredict();
    }, 100);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      
      if (localModelInstance) {
        try {
          if (localModelInstance instanceof tf.Sequential) {
             localModelInstance.dispose();
          } else {
             localModelInstance.dispose();
          }
        } catch (e) {}
      }
    };
  }, [isDataInDatabase, metricMode, dateRange]);

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none h-full relative overflow-hidden group [content-visibility:auto] [contain-intrinsic-size:350px]">
      <CardHeader className="pb-3 border-b border-white/5 relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-sm font-mono text-accent flex items-center gap-2">
              <Brain className="h-4 w-4" /> Neural Volume Predictor
            </CardTitle>
            <CardDescription className="text-[10px] font-mono mt-1">
              Deep LSTM Architecture for Time-Series Forecasting.
            </CardDescription>
          </div>
          
          <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-1">
            <button
              onClick={() => setMetricMode("ms")}
              disabled={isTraining}
              className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 " + (metricMode === "ms" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5 disabled:opacity-50")}
            >
              <Clock className="h-3 w-3" /> Time Listened (Hrs)
            </button>
            <button
              onClick={() => setMetricMode("plays")}
              disabled={isTraining}
              className={"px-3 py-1.5 text-[10px] font-mono rounded-md transition-all flex items-center gap-1.5 " + (metricMode === "plays" ? "bg-primary text-primary-foreground font-bold shadow-sm shadow-primary/25 border border-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5 disabled:opacity-50")}
            >
              <Disc3 className="h-3 w-3" /> Play Count
            </button>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="pt-6 relative z-10">
        <div className="h-[250px] w-full min-w-0">
          {isTraining ? (
            <div className="h-full flex flex-col items-center justify-center gap-4">
              <div className="flex items-center gap-3 text-accent">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="font-mono text-sm font-bold animate-pulse">
                  {isFineTuning ? "Fine-Tuning Local LSTM Model..." : "Training LSTM from Scratch..."}
                </span>
              </div>
              <div className="flex gap-4 text-[10px] font-mono text-muted-foreground">
                <Badge variant="outline" className="border-accent/20 text-accent/80 flex gap-1 items-center">
                  <Cpu className="h-3 w-3" /> Backend: {backendName.toUpperCase()}
                </Badge>
                <Badge variant="outline" className="border-white/10">
                  Epoch: {epochsRun}/{totalEpochsTarget}
                </Badge>
                <Badge variant="outline" className="border-white/10">
                  Loss: {currentLoss !== null ? currentLoss.toFixed(4) : "..."}
                </Badge>
              </div>
              <div className="w-48 h-1 bg-white/5 rounded-full overflow-hidden mt-2">
                <div 
                  className="h-full bg-accent transition-all duration-300" 
                  style={{ width: ((epochsRun / totalEpochsTarget) * 100) + "%" }}
                />
              </div>
            </div>
          ) : isModelReady ? (
            <ResponsiveContainer width="100%" height="100%" debounce={50} minWidth={0} minHeight={0}>
              <AreaChart data={predictionData} margin={{ top: 5, right: 0, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorPredict" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis 
                  dataKey="dateLabel" 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                  axisLine={false}
                  tickLine={false}
                  minTickGap={30}
                />
                <YAxis 
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: 'monospace' }} 
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip 
                  isAnimationActive={false}
                  contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '12px', pointerEvents: 'none' }}
                  itemStyle={{ fontFamily: 'monospace' }}
                  labelStyle={{ color: 'rgba(255,255,255,0.5)', marginBottom: '4px' }}
                />
                <Area 
                  type="monotone" 
                  dataKey="actualValue" 
                  name={metricMode === "ms" ? "Hours Listened" : "Plays"}
                  stroke="var(--primary)" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorActual)" 
                  activeDot={{ r: 4, fill: "var(--primary)", stroke: "#000", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                <Area 
                  type="monotone" 
                  dataKey="predictedValue" 
                  name={metricMode === "ms" ? "Predicted Hours" : "Predicted Plays"}
                  stroke="var(--accent)" 
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  fillOpacity={1} 
                  fill="url(#colorPredict)" 
                  activeDot={{ r: 4, fill: "var(--accent)", stroke: "#000", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center">
              <p className="text-xs font-mono text-muted-foreground text-center">
                Insufficient data to train temporal predictor.<br/>Requires at least 12 months of history.
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

