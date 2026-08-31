"use client";

import React, { useEffect, useState } from "react";
import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-webgl";
import "@tensorflow/tfjs-backend-cpu";
import { getAllValidPlaysFromDB } from "@/lib/vault-db";

/**
 * Headless Machine Learning Trainer that runs silently in the background.
 * Implements LSTM (Long Short-Term Memory) time-series forecasting.
 * Uses Incremental Learning (Transfer Learning): it loads the previous model
 * from IndexedDB if it exists, and fine-tunes it on new data, otherwise
 * it builds a fresh LSTM model from scratch.
 */
export function VaultBackgroundMLTrainer({ isDataInDatabase }: { isDataInDatabase: boolean }) {
  const [status, setStatus] = useState<"idle" | "training" | "ready">("idle");

  useEffect(() => {
    if (!isDataInDatabase) return;
    
    let isMounted = true;
    
    const preTrainModels = async () => {
      setStatus("training");
      
      try {
        try {
          await tf.ready();
        } catch {
          try {
            await tf.setBackend("cpu");
            await tf.ready();
          } catch (backendErr) {
            console.warn("[Background ML] TensorFlow backend not available:", backendErr);
            if (isMounted) setStatus("idle");
            return;
          }
        }
        
        const historyData = await getAllValidPlaysFromDB();
        
        const monthlyValues: Record<string, number> = {};
        historyData.forEach((item) => {
          if (item.ms_played < 30000) return;
          const d = new Date(item.ts);
          if (isNaN(d.getTime())) return;
          
          const yearStr = d.getFullYear().toString();
          const monthStr = String(d.getMonth() + 1).padStart(2, "0");
          const ym = yearStr + "-" + monthStr;
          
          monthlyValues[ym] = (monthlyValues[ym] || 0) + (item.ms_played / 3600000); 
        });

        const sortedKeys = Object.keys(monthlyValues).sort();
        if (sortedKeys.length >= 12) {
          const rawY = sortedKeys.map((k) => monthlyValues[k]);
          const yMax = Math.max(...rawY);
          const yMin = Math.min(...rawY);
          const yNorm = rawY.map((val) => (val - yMin) / (yMax - yMin === 0 ? 1 : yMax - yMin));

          const windowSize = 6;
          const X_data: number[][] = [];
          const Y_data: number[] = [];

          for (let i = 0; i <= yNorm.length - windowSize - 1; i++) {
            // LSTM expects 3D tensor shape [batch, time_steps, features]
            // We push 2D arrays here, and tensor3d will shape them correctly
            const window = yNorm.slice(i, i + windowSize).map(v => [v]);
            X_data.push(window as any);
            Y_data.push(yNorm[i + windowSize]);
          }

          let model: tf.LayersModel | tf.Sequential;
          let isFineTuning = false;

          try {
            // 1. Attempt to load the pre-trained LSTM model
            model = await tf.loadLayersModel('indexeddb://spotify-volume-lstm-model');
            model.compile({ optimizer: tf.train.adam(0.005), loss: "meanSquaredError" }); // Lower learning rate for fine-tuning
            isFineTuning = true;
            console.log("[ML] Fine-tuning existing LSTM model from IndexedDB...");
          } catch (e) {
            // 2. Build a fresh LSTM architecture if no previous model exists
            const seqModel = tf.sequential();
            
            // Advanced LSTM layer for deep time-series pattern recognition
            seqModel.add(tf.layers.lstm({
              units: 32,
              returnSequences: false,
              inputShape: [windowSize, 1] // [6 time steps, 1 feature metric]
            }));
            
            seqModel.add(tf.layers.dropout({ rate: 0.2 })); // Prevent overfitting
            seqModel.add(tf.layers.dense({ units: 16, activation: "relu" }));
            seqModel.add(tf.layers.dense({ units: 1 })); // Output next month's predicted value

            seqModel.compile({ optimizer: tf.train.adam(0.01), loss: "meanSquaredError" });
            model = seqModel;
            console.log("[ML] Building and training fresh LSTM model from scratch...");
          }

          const xs = tf.tensor3d(X_data as unknown as number[][][], [X_data.length, windowSize, 1]);
          const ys = tf.tensor2d(Y_data, [Y_data.length, 1]);
          
          await model.fit(xs, ys, {
            // If fine-tuning, we only need 25 epochs to adjust weights to new recent data
            // If starting from scratch, we need 80 epochs to learn initial patterns
            epochs: isFineTuning ? 25 : 80,
            batchSize: 16, 
            yieldEvery: "epoch" 
          });
          
          // Overwrite/Save the matured model to IndexedDB for next time
          await model.save('indexeddb://spotify-volume-lstm-model');
          
          xs.dispose();
          ys.dispose();
          
          // DO NOT DISPOSE THE MODEL. Let it persist in cache for UI interaction!
        }
        
      } catch (e) {
        console.error("Background ML Pre-training failed silently:", e);
      } finally {
        if (isMounted) setStatus("ready");
      }
    };
    
    // Delay the start by 3 seconds to let the main dashboard UI finish rendering first
    const timer = setTimeout(preTrainModels, 3000);
    
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [isDataInDatabase]);
  
  return null;
}
