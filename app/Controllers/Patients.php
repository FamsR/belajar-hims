<?php

namespace App\Controllers;

use App\Models\PatientModel;

class Patients extends BaseController
{
    public function index()
    {
        $patientModel = new PatientModel();
        $data['patients'] = $patientModel->findAll();
        return view('patients/index', $data);
    }
}