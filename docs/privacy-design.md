# Privacy design

This demo is designed around opt-in participation for crowdsourced mess menus and student-submitted campus signals. Consent version and timestamp are recorded; campus membership is checked against verified college email and hostel assignment. No precise user location is collected. Drop point coordinates describe the hostel/campus delivery point only.

Signals that have earned rewards are soft-deleted during moderation so the ledger remains auditable. Rewards use append-only, uniquely keyed entries. Self-confirmation, duplicate signals, and submissions below the consensus threshold do not earn points; suspected anomalies can create a fraud flag for review.

Settings expose data export and deletion endpoints. Deletion anonymizes or removes personal account data while retaining legally/operationally necessary aggregate order and reward audit records only in the local demo's explicit deletion policy. Minimize retention when adapting this design.

These choices are design intent aligned with general data minimization, purpose limitation, and consent principles associated with India's DPDP Act. This document is not legal advice or a compliance certification; obtain legal and security review before deployment.
