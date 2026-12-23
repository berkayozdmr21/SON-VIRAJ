// Benzin ve hasar: her araba kendi deposunu ve hasarını taşır.
import * as THREE from 'three';
import { deformCar } from './cars.js';

export const DRIVE_LIMIT = 60; // bu hasarın üstünde yarışa ve göreve çıkılamaz
export const RACE_NEED = 0.7;  // bir yarışı bitirmek için gereken yaklaşık depo

export function care(mine) {
  if (typeof mine.fuel !== 'number') mine.fuel = 1;
  if (typeof mine.damage !== 'number') mine.damage = 0;
  return mine;
}
export const isElectric = car => car.cyl === 0;
export const fuelName = car => (isElectric(car) ? 'şarj' : 'benzin');
export const tankLiters = car => (isElectric(car) ? 90 : Math.round(38 + car.kw * 0.05));
export const fullTankPrice = car => Math.round((600 + car.price * 0.004) / 100) * 100;
export const repairPrice = (car, damage) => Math.ceil(damage * (1500 + car.price * 0.03) / 100 / 100) * 100;
export const powerFactor = d => 1 - Math.min(100, d) * 0.0035;
export const gripFactor = d => 1 - Math.min(100, d) * 0.0012;
export const damageFromHit = impact => (impact > 4 ? (impact - 4) * 1.5 : 0);
// parası yetmeyen elindekini öder, oyunda kimse kilitli kalmaz
export function charge(save, cost) { const paid = Math.min(save.money, Math.round(cost)); save.money -= paid; return paid; }
// yakıt tüketimi: range = tam gazla bir depoyla gidilen metre
export const burn = (v, dt, range) => v.speed * dt * (0.35 + 0.65 * v.throttle + (v.boost ? 0.6 : 0)) / range;

// aynı hasar miktarı hep aynı yerleri göçertir
export function damagePoints(model, damage) {
  const { W, L, H } = model.dims;
  return [[W * 0.42, 0.62, L * 0.46, 8], [-W * 0.5, 0.7, L * 0.08, 22], [W * 0.36, 0.7, -L * 0.46, 36], [W * 0.5, 0.65, -L * 0.18, 50], [-W * 0.35, 0.65, L * 0.47, 65], [0.1, H, -0.1, 80]]
    .filter(p => damage >= p[3]).map(p => new THREE.Vector3(p[0], p[1], p[2]));
}
export function applyDamage(model, damage) {
  for (const p of damagePoints(model, damage)) deformCar(model, p, 0.9, 0.12 + damage * 0.0022);
}
