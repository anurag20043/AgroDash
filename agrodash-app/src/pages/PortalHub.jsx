import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bike, BrainCircuit, ShieldCheck, Sprout, Timer, UserCheck } from 'lucide-react';

export default function PortalHub() {
  return (
    <div className="app-shell">
      <section className="hero-banner">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(34,197,94,0.2)', color: '#bbf7d0', padding: '6px 14px', borderRadius: 999, fontSize: '0.82rem', fontWeight: 700, marginBottom: 16 }}>
          <Timer size={14} /> AI-Assisted 10-Minute Agri-Supply &amp; Guided Govt. Scheme Platform
        </div>
        <h1>
          <Sprout size={38} style={{ verticalAlign: 'middle', color: '#4ade80', marginRight: 8 }} />
          AgroDash
        </h1>
        <p>
          Empowering farmers with 10-minute rapid delivery of fertilizers, seeds &amp; bio-inputs from rural micro-hubs,
          paired with an AI Agronomist and a dedicated Personal Supervisor to apply for government schemes.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap', fontSize: '0.84rem', color: '#86efac' }}>
          <span><BrainCircuit size={14} style={{ verticalAlign: 'middle' }} /> AI Crop &amp; Scheme Matcher</span>
          <span>• Live 10-Minute SLA Countdown</span>
          <span>• Real-Time Supervisor Chat</span>
        </div>
      </section>

      <div className="portal-cards">
        <div className="portal-card">
          <div>
            <div className="portal-icon-box" style={{ background: 'linear-gradient(135deg, #16a34a, #15803d)' }}>
              <Sprout size={26} />
            </div>
            <h2 style={{ fontSize: '1.22rem', marginBottom: 8 }}>Farmer Portal</h2>
            <p className="muted" style={{ marginBottom: 14 }}>
              Order fertilizers, seeds &amp; drip kits in 10 minutes, consult the AI Agronomist for crop issues, check AI-matched government schemes, and chat live with your Personal Supervisor.
            </p>
            <div style={{ fontSize: '0.78rem', color: '#335240', background: '#f3f7f4', padding: 10, borderRadius: 10 }}>
              <strong>2 Demo Farmers:</strong><br />farmer@agrodash.app &nbsp;|&nbsp; lakshmi@agrodash.app
            </div>
          </div>
          <Link to="/login/farmer" className="btn btn-green" style={{ width: '100%' }}>
            Farmer Login / Register <ArrowRight size={16} />
          </Link>
        </div>

        <div className="portal-card">
          <div>
            <div className="portal-icon-box" style={{ background: 'linear-gradient(135deg, #7c3aed, #6d28d9)' }}>
              <UserCheck size={26} />
            </div>
            <h2 style={{ fontSize: '1.22rem', marginBottom: 8 }}>Personal Supervisor Portal</h2>
            <p className="muted" style={{ marginBottom: 14 }}>
              Dedicated Agri-Supervisors: review farmers' AI-matched government schemes (PM-KISAN, PMFBY, PM-KUSUM, KCC), verify documents, submit applications, and chat live with farmers.
            </p>
            <div style={{ fontSize: '0.78rem', color: '#335240', background: '#f3f7f4', padding: 10, borderRadius: 10 }}>
              <strong>2 Demo Supervisors:</strong><br />supervisor@agrodash.app &nbsp;|&nbsp; raghav.sup@agrodash.app
            </div>
          </div>
          <Link to="/login/supervisor" className="btn btn-violet" style={{ width: '100%' }}>
            Supervisor Login <ArrowRight size={16} />
          </Link>
        </div>

        <div className="portal-card">
          <div>
            <div className="portal-icon-box" style={{ background: 'linear-gradient(135deg, #d97706, #b45309)' }}>
              <Bike size={26} />
            </div>
            <h2 style={{ fontSize: '1.22rem', marginBottom: 8 }}>10-Min Delivery Rider Portal</h2>
            <p className="muted" style={{ marginBottom: 14 }}>
              Rural Micro-Hub EV delivery partners: pack rapid agri-supply orders within 2 minutes, beat the live 10-minute countdown clock, verify farmer OTP, and earn on-time SLA bonuses.
            </p>
            <div style={{ fontSize: '0.78rem', color: '#335240', background: '#f3f7f4', padding: 10, borderRadius: 10 }}>
              <strong>2 Demo Riders:</strong><br />rider@agrodash.app &nbsp;|&nbsp; mahesh.rider@agrodash.app
            </div>
          </div>
          <Link to="/login/rider" className="btn btn-amber" style={{ width: '100%' }}>
            Rider Login / Apply <ArrowRight size={16} />
          </Link>
        </div>
      </div>

      <div className="container" style={{ paddingTop: 0 }}>
        <div
          className="card"
          style={{
            background: '#062c1c',
            color: '#fff',
            borderColor: '#14532d',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(34,197,94,0.22)', display: 'grid', placeItems: 'center', color: '#86efac' }}>
              <ShieldCheck size={24} />
            </div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>AgroDash Organisation Command Website (Separate Portal)</h3>
              <p style={{ color: '#bbf7d0', fontSize: '0.85rem' }}>
                Strictly for AgroDash Organisation Admins &amp; Ops — manage 10-min hub inventory, government scheme catalog, supervisor assignments, and cloud API telemetry.
              </p>
            </div>
          </div>
          <a href={import.meta.env.PROD ? '/org' : 'http://localhost:5184'} target={import.meta.env.PROD ? '_self' : '_blank'} rel="noreferrer" className="btn btn-green">
            Open Organisation Website <ArrowRight size={15} />
          </a>
        </div>
      </div>
    </div>
  );
}
