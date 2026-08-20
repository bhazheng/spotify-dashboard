import React, { useEffect, useState, useRef } from "react";
import * as tf from "@tensorflow/tfjs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Brain, Cpu, TrendingUp } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";

import { getVaultDB, getAllValidPlaysFromDB } from "@/lib/vault-db";

interface TfjsPredictorProps {
  isDataInDatabase: boolean;
}

export function TfjsPredictor({ isDataInDatabase }: TfjsPredictorProps) {
  const [isTraining, setIsTraining] = useState(false);
  const [epochsRun, setEpochsRun] = useState(0);
  const [currentLoss, setCurrentLoss] = useState<number | null>(null);
  const [predictionData, setPredictionData] = useState<any[]>([]);
  const [isModelReady, setIsModelReady] = useState(false);
  
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isDataInDatabase) return;

    let isMounted = true;
    
    const trainAndPredict = async () => {
      setIsTraining(true);
      setEpochsRun(0);
      
      // Fetch history data efficiently from IndexedDB
      const historyData = await getAllValidPlaysFromDB();

      // 1. Data Preparation (Aggregating plays per month)
      const monthlyCounts: Record<string, number> = {};
      
      historyData.forEach((item) => {
        if (item.ms_played < 30000) return;
        const d = new Date(item.ts);
        if (isNaN(d.getTime())) return;
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        monthlyCounts[ym] = (monthlyCounts[ym] || 0) + 1;
      });

      const sortedKeys = Object.keys(monthlyCounts).sort();
      if (sortedKeys.length < 12) {
        // Not enough data for meaningful time series (need at least 1 year)
        setIsTraining(false);
        return; 
      }

      // Convert to normalized arrays for TF
      const rawY = sortedKeys.map(k => monthlyCounts[k]);
      
      // Normalize Y (min-max scaling) to help Neural Net converge faster
      const yMax = Math.max(...rawY);
      const yMin = Math.min(...rawY);
      const yNorm = rawY.map(val => (val - yMin) / (yMax - yMin === 0 ? 1 : yMax - yMin));

      // We will use a sliding window of size 3 (look back 3 months to predict next month)
      const windowSize = 3;
      const X_data = [];
      const Y_data = [];

      for (let i = 0; i <= yNorm.length - windowSize - 1; i++) {
        X_data.push(yNorm.slice(i, i + windowSize));
        Y_data.push(yNorm[i + windowSize]);
      }

      // Convert to Tensors
      const xs = tf.tensor2d(X_data);
      const ys = tf.tensor2d(Y_data, [Y_data.length, 1]);

      // 2. Define Model (A simple Multi-Layer Perceptron / Dense Network)
      const model = tf.sequential();
      model.add(tf.layers.dense({ units: 16, inputShape: [windowSize], activation: 'relu' }));
      model.add(tf.layers.dense({ units: 8, activation: 'relu' }));
      model.add(tf.layers.dense({ units: 1 })); // Output layer

      model.compile({ optimizer: tf.train.adam(0.01), loss: 'meanSquaredError' });

      // 3. Train Model
      const totalEpochs = 100;
      
      await model.fit(xs, ys, {
        epochs: totalEpochs,
        batchSize: 8,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            if (!isMounted) return;
            setEpochsRun(epoch + 1);
            setCurrentLoss(logs?.loss || 0);
          }
        }
      });

      // Cleanup training tensors
      xs.dispose();
      ys.dispose();

      if (!isMounted) return;

      // 4. Predict the Future (Next 3 Months)
      const graphData: any[] = [];
      
      // Push historical data to graph
      sortedKeys.forEach((key, idx) => {
        graphData.push({
          dateLabel: key,
          actualPlays: rawY[idx],
          predictedPlays: null
        });
      });

      // Take the last `windowSize` months of real data to predict the next month
      let lastWindow = yNorm.slice(-windowSize);
      
      const lastRealDate = new Date(sortedKeys[sortedKeys.length - 1] + "-01");
      
      for(let step = 1; step <= 3; step++) {
        const inputTensor = tf.tensor2d([lastWindow]);
        const predNorm = (model.predict(inputTensor) as tf.Tensor).dataSync()[0];
        inputTensor.dispose();

        // Denormalize
        const predReal = Math.round((predNorm * (yMax - yMin)) + yMin);
        
        // Calculate next month string
        const nextDate = new Date(lastRealDate);
        nextDate.setMonth(nextDate.getMonth() + step);
        const nextYM = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;

        graphData.push({
          dateLabel: `${nextYM} (AI)`,
          actualPlays: null,
          predictedPlays: Math.max(0, predReal) // Can't have negative plays
        });

        // Slide window forward
        lastWindow.shift();
        lastWindow.push(predNorm);
      }

      setPredictionData(graphData);
      setIsModelReady(true);
      setIsTraining(false);
      
      model.dispose();
    };

    // Use setTimeout to allow the UI to render the loading state first before locking main thread heavily
    setTimeout(() => trainAndPredict(), 500);

    return () => {
      isMounted = false;
    };
  }, [isDataInDatabase]);

  if (!isDataInDatabase) return null;

  return (
    <Card className="liquid-glass border-none overflow-hidden mt-6">
      <CardHeader className="p-4 sm:p-5 border-b border-white/5 bg-black/10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="text-sm sm:text-base font-mono flex items-center gap-2 text-secondary">
              <Cpu className="h-4 w-4" />
              <span>TensorFlow Neural Net Forecasting</span>
            </CardTitle>
            <CardDescription className="text-[10px] sm:text-[11px] font-mono max-w-lg mt-1">
              A deep learning model trained locally in your browser using WebGL. It learns your monthly volume patterns to forecast the next 3 months.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="p-4 sm:p-6">
        {isTraining ? (
          <div className="flex flex-col items-center justify-center p-8 border border-white/5 bg-black/20 rounded-xl space-y-4">
            <Brain className="h-8 w-8 text-secondary animate-pulse" />
            <div className="text-center font-mono">
              <h4 className="text-sm font-bold text-foreground">Training AI Model...</h4>
              <p className="text-[10px] text-muted-foreground mt-1">
                Epoch: {epochsRun} / 100
              </p>
              {currentLoss !== null && (
                <p className="text-[10px] text-secondary mt-1">
                  Loss (MSE): {currentLoss.toFixed(4)}
                </p>
              )}
            </div>
            
            {/* Progress bar */}
            <div className="h-1.5 w-64 bg-black/40 rounded-full overflow-hidden border border-white/10">
              <div 
                className="h-full bg-secondary transition-all duration-75" 
                style={{ width: `${(epochsRun / 100) * 100}%` }}
              />
            </div>
          </div>
        ) : isModelReady ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-secondary" />
              <h4 className="text-xs font-mono font-bold">Total Listening Volume Forecast</h4>
            </div>
            
            <div className="h-[300px] w-full" ref={chartRef}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={predictionData} margin={{ top: 20, right: 20, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis 
                    dataKey="dateLabel" 
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "monospace" }} 
                    axisLine={false} 
                    tickLine={false}
                    minTickGap={30}
                  />
                  <YAxis 
                    tick={{ fill: "var(--muted-foreground)", fontSize: 10, fontFamily: "monospace" }} 
                    axisLine={false} 
                    tickLine={false} 
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: "rgba(40,40,40,0.95)", borderColor: "rgba(168,153,132,0.2)", borderRadius: "8px", fontSize: "12px", fontFamily: "monospace" }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace' }} />
                  
                  <Line 
                    type="monotone" 
                    dataKey="actualPlays" 
                    name="Historical Plays" 
                    stroke="var(--foreground)" 
                    strokeWidth={2} 
                    dot={false}
                    activeDot={{ r: 4, fill: "var(--foreground)", stroke: "var(--background)", strokeWidth: 2 }}
                  />
                  
                  <Line 
                    type="monotone" 
                    dataKey="predictedPlays" 
                    name="AI Forecast" 
                    stroke="var(--secondary)" 
                    strokeWidth={2} 
                    strokeDasharray="5 5"
                    dot={{ r: 3, fill: "var(--secondary)" }}
                    activeDot={{ r: 5, fill: "var(--secondary)", stroke: "var(--background)", strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            
            <p className="text-[9px] font-mono text-muted-foreground text-center">
              * The forecast is generated by a 3-layer Dense Neural Network using a 3-month sliding window technique on your historical data.
            </p>
          </div>
        ) : (
          <div className="text-center p-8 font-mono text-xs text-muted-foreground">
            Insufficient historical data to train a time-series model.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
