<!DOCTYPE html>
<html lang="id">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Data Pasien HIMS</title>
</head>

<body>
    <h1>Data Pasien</h1>

    <table border="1" cellpadding="10">
        <thead>
            <tr>
                <th>No</th>
                <th>No. Rekam Medis</th>
                <th>Nama Pasien</th>
                <th>Tanggal Lahir</th>
                <th>Gender</th>
                <th>Alamat</th>
                <th>No. Telepon</th>
            </tr>
        </thead>

        <tbody>
            <?php $no = 1; ?>

            <?php foreach ($patients as $patient): ?>
                <tr>
                    <td><?= $no++ ?></td>
                    <td><?= esc($patient['medical_record_number']) ?></td>
                    <td><?= esc($patient['patient_name']) ?></td>
                    <td><?= esc($patient['birth_date']) ?></td>
                    <td><?= esc($patient['gender']) ?></td>
                    <td><?= esc($patient['address']) ?></td>
                    <td><?= esc($patient['phone_number']) ?></td>
                </tr>
            <?php endforeach; ?>

        </tbody>
    </table>
</body>