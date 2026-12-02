<?php

namespace App\Controllers;

use App\Models\PatientModel;
use App\Models\VisitModel;

class Patients extends BaseController
{
    public function index()
    {
        $patientModel = new PatientModel();
        $data['patients'] = $patientModel->findAll();
        return view('patients/index', $data);
    }

    public function create()
    {
        return view('patients/create');
    }

    public function store()
    {
        $patientModel = new PatientModel();

        $patientModel->insert([
            'medical_record_number' => $this->request->getPost('medical_record_number'),
            'patient_name' => $this->request->getPost('patient_name'),
            'birth_date' => $this->request->getPost('birth_date'),
            'gender' => $this->request->getPost('gender'),
            'address' => $this->request->getPost('address'),
            'phone_number' => $this->request->getPost('phone_number'),
        ]);

        return redirect()->to('/patients');
    }

    public function edit($id)
    {
        $patientModel = new PatientModel();

        $data['patient'] = $patientModel->find($id);

        return view('patients/edit', $data);
    }

    public function update($id)
    {
        $patientModel = new PatientModel();

        $patientModel->update($id, [
            'patient_name' => $this->request->getPost('patient_name'),
            'birth_date' => $this->request->getPost('birth_date'),
            'gender' => $this->request->getPost('gender'),
            'address' => $this->request->getPost('address'),
            'phone_number' => $this->request->getPost('phone_number'),
        ]);

        return redirect()->to('/patients');
    }

    public function delete($id)
    {
        $patientModel = new PatientModel();
        $visitModel = new VisitModel();

        $visits = $visitModel
            ->where('patient_id', $id)
            ->countAllResults();

        if ($visits > 0) {
            return redirect()->to('/patients')
                ->with('error', 'Pasien tidak dapat dihapus karena memiliki riwayat kunjungan.');
        }

        $patientModel->delete($id);

        return redirect()->to('/patients')
            ->with('success', 'Data pasien berhasil dihapus');
    }
}